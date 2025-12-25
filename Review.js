const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    book: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Book',
        required: true
    },
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },
    title: String,
    comment: {
        type: String,
        required: [true, 'التعليق مطلوب']
    },
    likes: {
        type: Number,
        default: 0
    },
    dislikes: {
        type: Number,
        default: 0
    },
    isVerifiedPurchase: {
        type: Boolean,
        default: false
    },
    helpful: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    notHelpful: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    replies: [{
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        comment: String,
        createdAt: {
            type: Date,
            default: Date.now
        }
    }],
    isApproved: {
        type: Boolean,
        default: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Update book rating when review is added/updated/deleted
reviewSchema.post('save', async function() {
    await this.model('Review').updateBookRating(this.book);
});

reviewSchema.post('findOneAndDelete', async function(doc) {
    if (doc) {
        await doc.model('Review').updateBookRating(doc.book);
    }
});

// Static method to update book rating
reviewSchema.statics.updateBookRating = async function(bookId) {
    const Review = this;
    const Book = mongoose.model('Book');
    
    const stats = await Review.aggregate([
        { $match: { book: mongoose.Types.ObjectId(bookId), isApproved: true } },
        {
            $group: {
                _id: '$book',
                averageRating: { $avg: '$rating' },
                reviewsCount: { $sum: 1 }
            }
        }
    ]);
    
    if (stats.length > 0) {
        await Book.findByIdAndUpdate(bookId, {
            rating: parseFloat(stats[0].averageRating.toFixed(1)),
            reviewsCount: stats[0].reviewsCount
        });
    }
};

module.exports = mongoose.model('Review', reviewSchema);