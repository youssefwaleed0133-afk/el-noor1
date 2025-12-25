const mongoose = require('mongoose');

const categorySchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'اسم التصنيف مطلوب'],
        unique: true,
        trim: true
    },
    arabicName: {
        type: String,
        required: [true, 'الاسم العربي مطلوب']
    },
    description: String,
    icon: {
        type: String,
        default: 'fas fa-folder'
    },
    color: {
        type: String,
        default: '#1a472a'
    },
    parentCategory: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
        default: null
    },
    level: {
        type: Number,
        default: 1
    },
    booksCount: {
        type: Number,
        default: 0
    },
    isActive: {
        type: Boolean,
        default: true
    },
    featured: {
        type: Boolean,
        default: false
    },
    order: {
        type: Number,
        default: 0
    },
    metadata: {
        views: {
            type: Number,
            default: 0
        },
        lastBookAdded: Date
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

// Update books count when books are added/removed
categorySchema.methods.updateBooksCount = async function() {
    const Book = mongoose.model('Book');
    const count = await Book.countDocuments({ category: this.name });
    this.booksCount = count;
    await this.save();
};

module.exports = mongoose.model('Category', categorySchema);