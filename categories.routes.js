const express = require('express');
const router = express.Router();
const Category = require('../models/Category');
const Book = require('../models/Book');

// Get all categories
router.get('/', async (req, res) => {
    try {
        const categories = await Category.find({ isActive: true })
            .sort('order')
            .select('-__v');

        res.json({ success: true, data: categories });
    } catch (error) {
        console.error('Get categories error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get category by ID
router.get('/:id', async (req, res) => {
    try {
        const category = await Category.findById(req.params.id);
        if (!category) {
            return res.status(404).json({ success: false, message: 'التصنيف غير موجود' });
        }

        // Get books in this category
        const { page = 1, limit = 12, sortBy = 'newest' } = req.query;
        const skip = (parseInt(page) - 1) * parseInt(limit);

        let sort = {};
        switch (sortBy) {
            case 'price-low':
                sort.price = 1;
                break;
            case 'price-high':
                sort.price = -1;
                break;
            case 'popular':
                sort.sold = -1;
                break;
            case 'rating':
                sort.rating = -1;
                break;
            case 'newest':
            default:
                sort.createdAt = -1;
                break;
        }

        const books = await Book.find({ 
            category: category.name,
            isAvailable: true 
        })
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .select('title author price discount coverImage rating level');

        const totalBooks = await Book.countDocuments({ 
            category: category.name,
            isAvailable: true 
        });
        const totalPages = Math.ceil(totalBooks / limit);

        // Increment category views
        category.metadata.views += 1;
        await category.save();

        res.json({
            success: true,
            data: {
                category,
                books,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages,
                    totalBooks,
                    hasNext: parseInt(page) < totalPages,
                    hasPrev: parseInt(page) > 1
                }
            }
        });
    } catch (error) {
        console.error('Get category by ID error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Create category (Admin only)
router.post('/', async (req, res) => {
    try {
        const category = new Category(req.body);
        await category.save();

        res.status(201).json({ success: true, data: category });
    } catch (error) {
        console.error('Create category error:', error);
        if (error.code === 11000) {
            return res.status(400).json({ success: false, message: 'اسم التصنيف موجود بالفعل' });
        }
        if (error.name === 'ValidationError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update category (Admin only)
router.put('/:id', async (req, res) => {
    try {
        const category = await Category.findByIdAndUpdate(
            req.params.id,
            { ...req.body, updatedAt: new Date() },
            { new: true, runValidators: true }
        );

        if (!category) {
            return res.status(404).json({ success: false, message: 'التصنيف غير موجود' });
        }

        res.json({ success: true, data: category });
    } catch (error) {
        console.error('Update category error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Delete category (Admin only)
router.delete('/:id', async (req, res) => {
    try {
        const category = await Category.findById(req.params.id);
        if (!category) {
            return res.status(404).json({ success: false, message: 'التصنيف غير موجود' });
        }

        // Check if category has books
        const booksCount = await Book.countDocuments({ category: category.name });
        if (booksCount > 0) {
            return res.status(400).json({ 
                success: false, 
                message: 'لا يمكن حذف التصنيف لأنه يحتوي على كتب' 
            });
        }

        await category.remove();

        res.json({ success: true, message: 'تم حذف التصنيف بنجاح' });
    } catch (error) {
        console.error('Delete category error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get category statistics
router.get('/:id/statistics', async (req, res) => {
    try {
        const category = await Category.findById(req.params.id);
        if (!category) {
            return res.status(404).json({ success: false, message: 'التصنيف غير موجود' });
        }

        const stats = await Book.aggregate([
            { $match: { category: category.name } },
            {
                $group: {
                    _id: null,
                    totalBooks: { $sum: 1 },
                    totalSold: { $sum: '$sold' },
                    totalRevenue: { $sum: { $multiply: ['$price', '$sold'] } },
                    avgPrice: { $avg: '$price' },
                    avgRating: { $avg: '$rating' },
                    booksByLevel: {
                        $push: {
                            level: '$level',
                            count: 1
                        }
                    }
                }
            },
            {
                $project: {
                    totalBooks: 1,
                    totalSold: 1,
                    totalRevenue: 1,
                    avgPrice: { $round: ['$avgPrice', 2] },
                    avgRating: { $round: ['$avgRating', 1] },
                    levelStats: {
                        $reduce: {
                            input: '$booksByLevel',
                            initialValue: [],
                            in: {
                                $concatArrays: [
                                    '$$value',
                                    {
                                        $cond: [
                                            { $in: ['$$this.level', '$$value.level'] },
                                            [],
                                            ['$$this']
                                        ]
                                    }
                                ]
                            }
                        }
                    }
                }
            }
        ]);

        res.json({ success: true, data: stats[0] || {} });
    } catch (error) {
        console.error('Get category statistics error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

module.exports = router;