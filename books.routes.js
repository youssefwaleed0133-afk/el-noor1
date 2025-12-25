const express = require('express');
const router = express.Router();
const Book = require('../models/Book');
const Category = require('../models/Category');
const Review = require('../models/Review');
const { authMiddleware } = require('../middleware/auth');

// Get all books with filters
router.get('/', async (req, res) => {
    try {
        const {
            page = 1,
            limit = 12,
            category,
            level,
            author,
            minPrice,
            maxPrice,
            discount,
            isNew,
            isFeatured,
            search,
            sortBy = 'newest'
        } = req.query;

        // Build query
        const query = {};

        if (category) query.category = category;
        if (level) query.level = level;
        if (author) query.author = { $regex: author, $options: 'i' };
        if (minPrice || maxPrice) {
            query.price = {};
            if (minPrice) query.price.$gte = parseFloat(minPrice);
            if (maxPrice) query.price.$lte = parseFloat(maxPrice);
        }
        if (discount === 'true') query.discount = { $gt: 0 };
        if (isNew === 'true') query.isNew = true;
        if (isFeatured === 'true') query.isFeatured = true;
        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { author: { $regex: search, $options: 'i' } },
                { description: { $regex: search, $options: 'i' } },
                { tags: { $regex: search, $options: 'i' } }
            ];
        }

        // Build sort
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

        // Execute query
        const skip = (parseInt(page) - 1) * parseInt(limit);
        const books = await Book.find(query)
            .sort(sort)
            .skip(skip)
            .limit(parseInt(limit))
            .select('-__v');

        const totalBooks = await Book.countDocuments(query);
        const totalPages = Math.ceil(totalBooks / limit);

        // Get categories for filter
        const categories = await Category.find({ isActive: true })
            .select('name arabicName booksCount')
            .sort('order');

        res.json({
            success: true,
            data: {
                books,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages,
                    totalBooks,
                    hasNext: parseInt(page) < totalPages,
                    hasPrev: parseInt(page) > 1
                },
                filters: {
                    categories,
                    levels: ['مبتدئ', 'متوسط', 'متقدم', 'عالم']
                }
            }
        });
    } catch (error) {
        console.error('Get books error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get featured books
router.get('/featured', async (req, res) => {
    try {
        const books = await Book.find({ isFeatured: true, isAvailable: true })
            .sort('-createdAt')
            .limit(8)
            .select('title author price discount coverImage rating sold');

        res.json({ success: true, data: books });
    } catch (error) {
        console.error('Get featured books error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get new arrivals
router.get('/new-arrivals', async (req, res) => {
    try {
        const books = await Book.find({ isNew: true, isAvailable: true })
            .sort('-createdAt')
            .limit(8)
            .select('title author price discount coverImage rating');

        res.json({ success: true, data: books });
    } catch (error) {
        console.error('Get new arrivals error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get discounted books
router.get('/discounted', async (req, res) => {
    try {
        const books = await Book.find({ discount: { $gt: 0 }, isAvailable: true })
            .sort('-discount')
            .limit(8)
            .select('title author price discount coverImage originalPrice');

        res.json({ success: true, data: books });
    } catch (error) {
        console.error('Get discounted books error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Get book by ID
router.get('/:id', async (req, res) => {
    try {
        const book = await Book.findById(req.params.id)
            .populate('scholarId', 'name biography')
            .populate('relatedBooks', 'title author price coverImage');

        if (!book) {
            return res.status(404).json({ success: false, message: 'الكتاب غير موجود' });
        }

        // Increment view count
        book.metadata.views += 1;
        await book.save();

        // Get related books (same category)
        const relatedBooks = await Book.find({
            _id: { $ne: book._id },
            category: book.category,
            isAvailable: true
        })
        .limit(4)
        .select('title author price discount coverImage rating');

        // Get reviews
        const reviews = await Review.find({ book: book._id, isApproved: true })
            .populate('user', 'name')
            .sort('-createdAt')
            .limit(5);

        res.json({
            success: true,
            data: {
                book,
                relatedBooks,
                reviews
            }
        });
    } catch (error) {
        console.error('Get book by ID error:', error);
        if (error.name === 'CastError') {
            return res.status(400).json({ success: false, message: 'معرف الكتاب غير صحيح' });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Create new book (Admin only)
router.post('/', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const bookData = req.body;
        
        // Calculate final price
        if (bookData.discount && bookData.discount > 0) {
            bookData.originalPrice = bookData.price;
            bookData.price = bookData.price - (bookData.price * (bookData.discount / 100));
        }

        const book = new Book(bookData);
        await book.save();

        // Update category books count
        await Category.findOneAndUpdate(
            { name: book.category },
            { 
                $inc: { booksCount: 1 },
                $set: { 'metadata.lastBookAdded': new Date() }
            }
        );

        res.status(201).json({ success: true, data: book });
    } catch (error) {
        console.error('Create book error:', error);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Update book (Admin only)
router.put('/:id', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const book = await Book.findByIdAndUpdate(
            req.params.id,
            { ...req.body, updatedAt: new Date() },
            { new: true, runValidators: true }
        );

        if (!book) {
            return res.status(404).json({ success: false, message: 'الكتاب غير موجود' });
        }

        res.json({ success: true, data: book });
    } catch (error) {
        console.error('Update book error:', error);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Delete book (Admin only)
router.delete('/:id', authMiddleware, async (req, res) => {
    try {
        if (req.user.userType !== 'admin') {
            return res.status(403).json({ success: false, message: 'غير مصرح لك' });
        }

        const book = await Book.findByIdAndDelete(req.params.id);
        if (!book) {
            return res.status(404).json({ success: false, message: 'الكتاب غير موجود' });
        }

        // Update category books count
        await Category.findOneAndUpdate(
            { name: book.category },
            { $inc: { booksCount: -1 } }
        );

        res.json({ success: true, message: 'تم حذف الكتاب بنجاح' });
    } catch (error) {
        console.error('Delete book error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Add review
router.post('/:id/reviews', authMiddleware, async (req, res) => {
    try {
        const { rating, comment, title } = req.body;

        const review = new Review({
            user: req.user.userId,
            book: req.params.id,
            rating,
            comment,
            title,
            isVerifiedPurchase: true // You can check if user purchased this book
        });

        await review.save();

        res.status(201).json({ success: true, data: review });
    } catch (error) {
        console.error('Add review error:', error);
        if (error.name === 'ValidationError') {
            return res.status(400).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

// Search books
router.get('/search/:query', async (req, res) => {
    try {
        const { query } = req.params;
        const { limit = 10 } = req.query;

        const books = await Book.find(
            { $text: { $search: query } },
            { score: { $meta: 'textScore' } }
        )
        .sort({ score: { $meta: 'textScore' } })
        .limit(parseInt(limit))
        .select('title author price discount coverImage category');

        res.json({ success: true, data: books });
    } catch (error) {
        console.error('Search books error:', error);
        res.status(500).json({ success: false, message: 'حدث خطأ في السيرفر' });
    }
});

module.exports = router;