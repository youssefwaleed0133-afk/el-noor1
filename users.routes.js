const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Order = require('../models/Order');
const Wishlist = require('../models/Wishlist');
const { authMiddleware } = require('../middleware/auth');

// Get user profile
router.get('/profile', authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .select('-password -__v');

        if (!user) {
            return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
        }

        res.json({ success: true, data: user });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update user profile
router.put('/profile', authMiddleware, async (req, res) => {
    try {
        const updates = req.body;
        
        // Don't allow updating sensitive fields
        delete updates.password;
        delete updates.email;
        delete updates.userType;
        delete updates.isActive;

        const user = await User.findByIdAndUpdate(
            req.user.userId,
            { ...updates, updatedAt: new Date() },
            { new: true, runValidators: true }
        ).select('-password -__v');

        res.json({ 
            success: true, 
            data: user,
            message: 'تم تحديث الملف الشخصي بنجاح' 
        });
    } catch (error) {
        console.error('Update profile error:', error);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update password
router.put('/password', authMiddleware, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            return res.status(400).json({ 
                success: false, 
                message: 'جميع الحقول مطلوبة' 
            });
        }

        if (newPassword.length < 6) {
            return res.status(400).json({ 
                success: false, 
                message: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل' 
            });
        }

        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
        }

        // Verify current password
        const isMatch = await user.comparePassword(currentPassword);
        if (!isMatch) {
            return res.status(400).json({ 
                success: false, 
                message: 'كلمة المرور الحالية غير صحيحة' 
            });
        }

        // Update password
        user.password = newPassword;
        await user.save();

        res.json({ success: true, message: 'تم تحديث كلمة المرور بنجاح' });
    } catch (error) {
        console.error('Update password error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get user statistics
router.get('/statistics', authMiddleware, async (req, res) => {
    try {
        const userId = req.user.userId;

        const [user, orders, wishlist] = await Promise.all([
            User.findById(userId).select('totalSpent totalOrders studentProgress istighfarCount'),
            Order.find({ user: userId }).select('total createdAt orderStatus'),
            Wishlist.findOne({ user: userId }).populate('items.book', 'title price')
        ]);

        // Calculate monthly spending
        const now = new Date();
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(now.getMonth() - 6);

        const monthlyStats = await Order.aggregate([
            {
                $match: {
                    user: userId,
                    createdAt: { $gte: sixMonthsAgo },
                    orderStatus: { $ne: 'cancelled' }
                }
            },
            {
                $group: {
                    _id: {
                        year: { $year: '$createdAt' },
                        month: { $month: '$createdAt' }
                    },
                    total: { $sum: '$total' },
                    count: { $sum: 1 }
                }
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } }
        ]);

        // Calculate favorite categories
        const categoryStats = await Order.aggregate([
            { $match: { user: userId } },
            { $unwind: '$items' },
            {
                $lookup: {
                    from: 'books',
                    localField: 'items.book',
                    foreignField: '_id',
                    as: 'book'
                }
            },
            { $unwind: '$book' },
            {
                $group: {
                    _id: '$book.category',
                    count: { $sum: '$items.quantity' },
                    totalSpent: { $sum: { $multiply: ['$items.price', '$items.quantity'] } }
                }
            },
            { $sort: { count: -1 } },
            { $limit: 5 }
        ]);

        res.json({
            success: true,
            data: {
                user,
                orders: {
                    total: orders.length,
                    completed: orders.filter(o => o.orderStatus === 'delivered').length,
                    pending: orders.filter(o => ['pending', 'processing', 'shipped'].includes(o.orderStatus)).length,
                    cancelled: orders.filter(o => o.orderStatus === 'cancelled').length
                },
                wishlist: wishlist ? wishlist.items.length : 0,
                monthlyStats,
                favoriteCategories: categoryStats
            }
        });
    } catch (error) {
        console.error('Get user statistics error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update student progress
router.put('/student-progress', authMiddleware, async (req, res) => {
    try {
        const { progress, completedBooks } = req.body;
        const user = await User.findById(req.user.userId);

        if (!user || user.userType !== 'student') {
            return res.status(400).json({ 
                success: false, 
                message: 'المستخدم ليس طالب علم' 
            });
        }

        // Validate progress
        const newProgress = Math.min(Math.max(progress, 0), 100);
        
        // Check for level upgrade
        let studentLevel = user.studentLevel;
        if (newProgress >= 100 && studentLevel === 'مبتدئ') {
            studentLevel = 'متوسط';
        } else if (newProgress >= 100 && studentLevel === 'متوسط') {
            studentLevel = 'متقدم';
        } else if (newProgress >= 100 && studentLevel === 'متقدم') {
            studentLevel = 'عالم';
        }

        user.studentProgress = newProgress;
        user.studentLevel = studentLevel;
        user.updatedAt = new Date();
        
        await user.save();

        res.json({ 
            success: true, 
            data: {
                studentProgress: user.studentProgress,
                studentLevel: user.studentLevel
            },
            message: newProgress >= 100 ? `مبروك! لقد تخرجت إلى مستوى ${studentLevel}` : 'تم تحديث التقدم'
        });
    } catch (error) {
        console.error('Update student progress error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Register as hafiz
router.post('/register-hafiz', authMiddleware, async (req, res) => {
    try {
        const { certificateNumber, certificateDate } = req.body;

        if (!certificateNumber) {
            return res.status(400).json({ 
                success: false, 
                message: 'رقم الشهادة مطلوب' 
            });
        }

        const user = await User.findById(req.user.userId);
        if (!user) {
            return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
        }

        user.userType = 'hafiz';
        user.hafizCertificate = {
            number: certificateNumber,
            date: certificateDate ? new Date(certificateDate) : new Date(),
            verified: false // Admin needs to verify
        };
        user.updatedAt = new Date();

        await user.save();

        res.json({ 
            success: true, 
            message: 'تم تقديم طلب تسجيل حافظ قرآن، يرجى انتظار المراجعة من الإدارة' 
        });
    } catch (error) {
        console.error('Register hafiz error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get all users (Admin only)
router.get('/', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const { page = 1, limit = 20, userType, search } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const query = {};
        if (userType) query.userType = userType;
        if (search) {
            query.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } }
            ];
        }

        const users = await User.find(query)
            .sort('-createdAt')
            .skip(skip)
            .limit(parseInt(limit))
            .select('-password -__v');

        const totalUsers = await User.countDocuments(query);
        const totalPages = Math.ceil(totalUsers / limit);

        // Get user statistics
        const stats = await User.aggregate([
            {
                $group: {
                    _id: '$userType',
                    count: { $sum: 1 },
                    totalSpent: { $sum: '$totalSpent' }
                }
            }
        ]);

        res.json({
            success: true,
            data: {
                users,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages,
                    totalUsers,
                    hasNext: parseInt(page) < totalPages,
                    hasPrev: parseInt(page) > 1
                },
                statistics: stats
            }
        });
    } catch (error) {
        console.error('Get all users error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update user (Admin only)
router.put('/:id', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const updates = req.body;
        const user = await User.findByIdAndUpdate(
            req.params.id,
            { ...updates, updatedAt: new Date() },
            { new: true, runValidators: true }
        ).select('-password -__v');

        if (!user) {
            return res.status(404).json({ success: false, message: 'المستخدم غير موجود' });
        }

        res.json({ success: true, data: user });
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

module.exports = router;