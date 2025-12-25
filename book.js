const mongoose = require('mongoose');

const bookSchema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, 'عنوان الكتاب مطلوب'],
        trim: true,
        index: true
    },
    author: {
        type: String,
        required: [true, 'اسم المؤلف مطلوب'],
        trim: true
    },
    category: {
        type: String,
        required: [true, 'التصنيف مطلوب'],
        enum: ['عقيدة', 'فقه', 'حديث', 'تفسير', 'سيرة', 'نساء', 'قرآن', 'أخلاق', 'تاريخ', 'لغة']
    },
    subCategory: {
        type: String,
        trim: true
    },
    level: {
        type: String,
        required: [true, 'مستوى الكتاب مطلوب'],
        enum: ['مبتدئ', 'متوسط', 'متقدم', 'عالم']
    },
    description: {
        type: String,
        required: [true, 'وصف الكتاب مطلوب']
    },
    detailedDescription: {
        type: String
    },
    price: {
        type: Number,
        required: [true, 'سعر الكتاب مطلوب'],
        min: 0
    },
    originalPrice: {
        type: Number,
        min: 0
    },
    discount: {
        type: Number,
        default: 0,
        min: 0,
        max: 100
    },
    stock: {
        type: Number,
        required: [true, 'الكمية المتاحة مطلوبة'],
        min: 0,
        default: 0
    },
    sold: {
        type: Number,
        default: 0
    },
    images: [{
        url: String,
        alt: String,
        isMain: {
            type: Boolean,
            default: false
        }
    }],
    coverImage: {
        type: String,
        default: 'https://images.unsplash.com/photo-1541963463532-d68292c34b19'
    },
    videoUrl: String,
    audioUrl: String,
    pages: Number,
    publisher: String,
    publicationYear: Number,
    language: {
        type: String,
        default: 'العربية'
    },
    isbn: String,
    edition: String,
    rating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    reviewsCount: {
        type: Number,
        default: 0
    },
    tags: [String],
    isFeatured: {
        type: Boolean,
        default: false
    },
    isNew: {
        type: Boolean,
        default: true
    },
    isAvailable: {
        type: Boolean,
        default: true
    },
    scholarId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Scholar'
    },
    relatedBooks: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Book'
    }],
    metadata: {
        views: {
            type: Number,
            default: 0
        },
        clicks: {
            type: Number,
            default: 0
        },
        addedToCart: {
            type: Number,
            default: 0
        }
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
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Virtual for final price after discount
bookSchema.virtual('finalPrice').get(function() {
    return this.price - (this.price * (this.discount / 100));
});

// Indexes for better performance
bookSchema.index({ title: 'text', description: 'text', author: 'text' });
bookSchema.index({ category: 1, level: 1 });
bookSchema.index({ price: 1 });
bookSchema.index({ rating: -1 });
bookSchema.index({ sold: -1 });
bookSchema.index({ isFeatured: 1 });
bookSchema.index({ isNew: 1 });

module.exports = mongoose.model('Book', bookSchema);