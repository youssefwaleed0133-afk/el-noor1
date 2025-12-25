const mongoose = require('mongoose');

const scholarSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'اسم العالم مطلوب'],
        unique: true,
        trim: true
    },
    arabicName: String,
    biography: String,
    birthYear: Number,
    deathYear: Number,
    era: {
        type: String,
        enum: ['صحابة', 'تابعون', 'الأئمة الأربعة', 'متقدم', 'متأخر', 'معاصر']
    },
    specialization: [{
        type: String,
        enum: ['عقيدة', 'فقه', 'حديث', 'تفسير', 'لغة', 'أصول', 'تاريخ']
    }],
    booksCount: {
        type: Number,
        default: 0
    },
    image: String,
    website: String,
    youtubeChannel: String,
    socialMedia: {
        twitter: String,
        facebook: String,
        instagram: String
    },
    isFeatured: {
        type: Boolean,
        default: false
    },
    rating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    metadata: {
        views: {
            type: Number,
            default: 0
        },
        followers: {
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
    timestamps: true
});

module.exports = mongoose.model('Scholar', scholarSchema);