const express = require('express');
const router = express.Router();
const Book = require('../models/Book');
const Order = require('../models/Order');
const User = require('../models/User');
const Category = require('../models/Category');
const { authMiddleware } = require('../middleware/auth');

// Get dashboard statistics (Admin only)
router.get('/dashboard', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);

        const lastMonth = new Date(today);
        lastMonth.setMonth(lastMonth.getMonth() - 1);

        // Get all statistics in parallel
        const [
            totalBooks,
            totalOrders,
            totalUsers,
            totalRevenue,
            todayOrders,
            yesterdayOrders,
            categoryStats,
            recentOrders,
            lowStockBooks,
            topSellingBooks
        ] = await Promise.all([
            Book.countDocuments(),
            Order.countDocuments(),
            User.countDocuments(),
            Order.aggregate([
                { $match: { orderStatus: { $ne: 'cancelled' } } },
                { $group: { _id: null, total: { $sum: '$total' } } }
            ]),
            Order.countDocuments({ createdAt: { $gte: today } }),
            Order.countDocuments({ 
                createdAt: { 
                    $gte: yesterday, 
                    $lt: today 
                } 
            }),
            Category.aggregate([
                { $match: { isActive: true } },
                {
                    $lookup: {
                        from: 'books',
                        localField: 'name',
                        foreignField: 'category',
                        as: 'books'
                    }
                },
                {
                    $project: {
                        name: 1,
                        arabicName: 1,
                        booksCount: 1,
                        totalSold: { $sum: '$books.sold' },
                        totalRevenue: { 
                            $sum: { 
                                $map: {
                                    input: '$books',
                                    as: 'book',
                                    in: { $multiply: ['$$book.price', '$$book.sold'] }
                                }
                            }
                        }
                    }
                },
                { $sort: { booksCount: -1 } }
            ]),
            Order.find()
                .sort('-createdAt')
                .limit(10)
                .populate('user', 'name email')
                .select('orderNumber total orderStatus createdAt'),
            Book.find({ stock: { $lt: 10 } })
                .sort('stock')
                .limit(10)
                .select('title stock price'),
            Book.find()
                .sort('-sold')
                .limit(10)
                .select('title sold price rating')
        ]);

        // Calculate growth percentages
        const orderGrowth = yesterdayOrders > 0 
            ? ((todayOrders - yesterdayOrders) / yesterdayOrders * 100).toFixed(1)
            : todayOrders > 0 ? 100 : 0;

        // Format data
        const dashboardData = {
            overview: {
                totalBooks,
                totalOrders,
                totalUsers,
                totalRevenue: totalRevenue[0]?.total || 0,
                todayOrders,
                orderGrowth: parseFloat(orderGrowth)
            },
            categories: categoryStats,
            recentOrders,
            alerts: {
                lowStock: lowStockBooks.length,
                lowStockBooks
            },
            topSelling: topSellingBooks,
            charts: {
                monthlyRevenue: await getMonthlyRevenue(),
                userGrowth: await getUserGrowth(),
                categoryDistribution: await getCategoryDistribution()
            }
        };

        res.json({ success: true, data: dashboardData });
    } catch (error) {
        console.error('Get dashboard statistics error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get monthly revenue
async function getMonthlyRevenue() {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const monthlyRevenue = await Order.aggregate([
        {
            $match: {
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
                revenue: { $sum: '$total' },
                orders: { $sum: 1 }
            }
        },
        {
            $sort: { '_id.year': 1, '_id.month': 1 }
        }
    ]);

    return monthlyRevenue.map(item => ({
        month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
        revenue: item.revenue,
        orders: item.orders
    }));
}

// Get user growth
async function getUserGrowth() {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const userGrowth = await User.aggregate([
        {
            $match: {
                createdAt: { $gte: sixMonthsAgo }
            }
        },
        {
            $group: {
                _id: {
                    year: { $year: '$createdAt' },
                    month: { $month: '$createdAt' }
                },
                users: { $sum: 1 }
            }
        },
        {
            $sort: { '_id.year': 1, '_id.month': 1 }
        }
    ]);

    return userGrowth.map(item => ({
        month: `${item._id.year}-${item._id.month.toString().padStart(2, '0')}`,
        users: item.users
    }));
}

// Get category distribution
async function getCategoryDistribution() {
    const distribution = await Book.aggregate([
        {
            $group: {
                _id: '$category',
                books: { $sum: 1 },
                sold: { $sum: '$sold' }
            }
        },
        { $sort: { books: -1 } }
    ]);

    return distribution;
}

// Get sales report
router.get('/sales-report', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const { startDate, endDate, groupBy = 'day' } = req.query;

        const matchStage = {};
        if (startDate || endDate) {
            matchStage.createdAt = {};
            if (startDate) matchStage.createdAt.$gte = new Date(startDate);
            if (endDate) matchStage.createdAt.$lte = new Date(endDate);
        }
        matchStage.orderStatus = { $ne: 'cancelled' };

        let groupStage;
        switch (groupBy) {
            case 'month':
                groupStage = {
                    _id: {
                        year: { $year: '$createdAt' },
                        month: { $month: '$createdAt' }
                    }
                };
                break;
            case 'week':
                groupStage = {
                    _id: {
                        year: { $year: '$createdAt' },
                        week: { $week: '$createdAt' }
                    }
                };
                break;
            case 'day':
            default:
                groupStage = {
                    _id: {
                        year: { $year: '$createdAt' },
                        month: { $month: '$createdAt' },
                        day: { $dayOfMonth: '$createdAt' }
                    }
                };
                break;
        }

        groupStage.totalRevenue = { $sum: '$total' };
        groupStage.totalOrders = { $sum: 1 };
        groupStage.averageOrderValue = { $avg: '$total' };
        groupStage.totalItems = { $sum: { $size: '$items' } };

        const salesReport = await Order.aggregate([
            { $match: matchStage },
            { $group: groupStage },
            { $sort: { '_id.year': 1, '_id.month': 1, '_id.day': 1 } }
        ]);

        res.json({ success: true, data: salesReport });
    } catch (error) {
        console.error('Get sales report error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get user statistics
router.get('/user-statistics', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const userStats = await User.aggregate([
            {
                $group: {
                    _id: '$userType',
                    count: { $sum: 1 },
                    totalSpent: { $sum: '$totalSpent' },
                    averageSpent: { $avg: '$totalSpent' },
                    totalOrders: { $sum: '$totalOrders' },
                    averageOrders: { $avg: '$totalOrders' }
                }
            }
        ]);

        const activeUsers = await User.countDocuments({
            lastLogin: { 
                $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) 
            }
        });

        const newUsers = await User.countDocuments({
            createdAt: { 
                $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) 
            }
        });

        res.json({
            success: true,
            data: {
                userStats,
                activeUsers,
                newUsers,
                totalUsers: await User.countDocuments()
            }
        });
    } catch (error) {
        console.error('Get user statistics error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

module.exports = router;