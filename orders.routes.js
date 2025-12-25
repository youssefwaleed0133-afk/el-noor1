const express = require('express');
const router = express.Router();
const Order = require('../models/Order');
const Book = require('../models/Book');
const User = require('../models/User');
const { authMiddleware } = require('../middleware/auth');

// Create new order
router.post('/', authMiddleware, async (req, res) => {
    try {
        const { items, shippingAddress, paymentMethod, istighfarCount, notes } = req.body;

        // Validate items
        if (!items || items.length === 0) {
            return res.status(400).json({ success: false, message: 'السلة فارغة' });
        }

        // Calculate subtotal and validate stock
        let subtotal = 0;
        const updatedItems = [];

        for (const item of items) {
            const book = await Book.findById(item.book);
            if (!book) {
                return res.status(400).json({ 
                    success: false, 
                    message: `الكتاب ${item.title} غير موجود` 
                });
            }

            if (book.stock < item.quantity) {
                return res.status(400).json({ 
                    success: false, 
                    message: `الكمية المتاحة من ${book.title} هي ${book.stock} فقط` 
                });
            }

            const itemTotal = item.price * item.quantity;
            subtotal += itemTotal;

            updatedItems.push({
                book: book._id,
                title: book.title,
                price: item.price,
                quantity: item.quantity,
                total: itemTotal
            });
        }

        // Get user for discount
        const user = await User.findById(req.user.userId);
        const userDiscount = user.getDiscount();

        // Calculate istighfar discount
        let istighfarDiscount = 0;
        if (istighfarCount && istighfarCount > 0) {
            istighfarDiscount = Math.min(Math.floor(istighfarCount / 100), 5); // Max 5%
            user.istighfarCount += istighfarCount;
            await user.save();
        }

        // Calculate total discount
        const discountPercent = Math.min(userDiscount + istighfarDiscount, 50); // Max 50%
        const discountAmount = subtotal * (discountPercent / 100);

        // Calculate shipping cost
        const shippingCost = subtotal >= 500 ? 0 : 50; // Free shipping over 500

        // Calculate total
        const total = subtotal - discountAmount + shippingCost;

        // Create order
        const order = new Order({
            user: req.user.userId,
            items: updatedItems,
            shippingAddress,
            subtotal,
            discount: discountAmount,
            discountType: userDiscount > 0 ? (user.userType === 'hafiz' ? 'hafiz' : 'student') : 'istighfar',
            shippingCost,
            total,
            paymentMethod,
            istighfarCount: istighfarCount || 0,
            notes
        });

        await order.save();

        // Update book stock and sold count
        for (const item of items) {
            await Book.findByIdAndUpdate(item.book, {
                $inc: { 
                    stock: -item.quantity,
                    sold: item.quantity,
                    'metadata.addedToCart': 1
                }
            });
        }

        // Update user statistics
        await User.findByIdAndUpdate(req.user.userId, {
            $inc: { 
                totalSpent: total,
                totalOrders: 1
            }
        });

        res.status(201).json({
            success: true,
            data: order,
            message: 'تم إنشاء الطلب بنجاح'
        });
    } catch (error) {
        console.error('Create order error:', error);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get user orders
router.get('/my-orders', authMiddleware, async (req, res) => {
    try {
        const { page = 1, limit = 10, status } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const query = { user: req.user.userId };
        if (status) query.orderStatus = status;

        const orders = await Order.find(query)
            .sort('-createdAt')
            .skip(skip)
            .limit(parseInt(limit))
            .populate('items.book', 'title coverImage');

        const totalOrders = await Order.countDocuments(query);
        const totalPages = Math.ceil(totalOrders / limit);

        res.json({
            success: true,
            data: {
                orders,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages,
                    totalOrders,
                    hasNext: parseInt(page) < totalPages,
                    hasPrev: parseInt(page) > 1
                }
            }
        });
    } catch (error) {
        console.error('Get user orders error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get order by ID
router.get('/:id', authMiddleware, async (req, res) => {
    try {
        const order = await Order.findOne({
            _id: req.params.id,
            user: req.user.userId
        })
        .populate('items.book', 'title author coverImage price')
        .populate('user', 'name email phone');

        if (!order) {
            return res.status(404).json({ success: false, message: 'الطلب غير موجود' });
        }

        res.json({ success: true, data: order });
    } catch (error) {
        console.error('Get order by ID error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update order status (Admin only)
router.patch('/:id/status', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const { orderStatus, trackingNumber, shippingCompany, notes } = req.body;

        const order = await Order.findByIdAndUpdate(
            req.params.id,
            {
                orderStatus,
                trackingNumber,
                shippingCompany,
                notes,
                updatedAt: new Date()
            },
            { new: true }
        );

        if (!order) {
            return res.status(404).json({ success: false, message: 'الطلب غير موجود' });
        }

        res.json({ success: true, data: order });
    } catch (error) {
        console.error('Update order status error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Cancel order
router.post('/:id/cancel', authMiddleware, async (req, res) => {
    try {
        const order = await Order.findOne({
            _id: req.params.id,
            user: req.user.userId
        });

        if (!order) {
            return res.status(404).json({ success: false, message: 'الطلب غير موجود' });
        }

        // Check if order can be cancelled
        if (!['pending', 'processing'].includes(order.orderStatus)) {
            return res.status(400).json({ 
                success: false, 
                message: 'لا يمكن إلغاء الطلب في هذه المرحلة' 
            });
        }

        // Update order status
        order.orderStatus = 'cancelled';
        order.updatedAt = new Date();
        await order.save();

        // Restore book stock
        for (const item of order.items) {
            await Book.findByIdAndUpdate(item.book, {
                $inc: { 
                    stock: item.quantity,
                    sold: -item.quantity
                }
            });
        }

        res.json({ success: true, message: 'تم إلغاء الطلب بنجاح' });
    } catch (error) {
        console.error('Cancel order error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get all orders (Admin only)
router.get('/', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const { page = 1, limit = 20, status, startDate, endDate } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        const query = {};
        if (status) query.orderStatus = status;
        if (startDate || endDate) {
            query.createdAt = {};
            if (startDate) query.createdAt.$gte = new Date(startDate);
            if (endDate) query.createdAt.$lte = new Date(endDate);
        }

        const orders = await Order.find(query)
            .sort('-createdAt')
            .skip(skip)
            .limit(parseInt(limit))
            .populate('user', 'name email')
            .populate('items.book', 'title');

        const totalOrders = await Order.countDocuments(query);
        const totalPages = Math.ceil(totalOrders / limit);

        // Calculate statistics
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const stats = await Order.aggregate([
            {
                $facet: {
                    todayStats: [
                        { $match: { createdAt: { $gte: today } } },
                        {
                            $group: {
                                _id: null,
                                count: { $sum: 1 },
                                revenue: { $sum: '$total' }
                            }
                        }
                    ],
                    totalStats: [
                        {
                            $group: {
                                _id: null,
                                count: { $sum: 1 },
                                revenue: { $sum: '$total' },
                                avgOrderValue: { $avg: '$total' }
                            }
                        }
                    ],
                    statusStats: [
                        {
                            $group: {
                                _id: '$orderStatus',
                                count: { $sum: 1 }
                            }
                        }
                    ]
                }
            }
        ]);

        res.json({
            success: true,
            data: {
                orders,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages,
                    totalOrders,
                    hasNext: parseInt(page) < totalPages,
                    hasPrev: parseInt(page) > 1
                },
                statistics: stats[0]
            }
        });
    } catch (error) {
        console.error('Get all orders error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

module.exports = router;