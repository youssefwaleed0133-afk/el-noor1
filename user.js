const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'الاسم مطلوب'],
        trim: true
    },
    email: {
        type: String,
        required: [true, 'البريد الإلكتروني مطلوب'],
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: [true, 'كلمة المرور مطلوبة'],
        minlength: 6
    },
    phone: {
        type: String,
        trim: true
    },
    address: {
        street: String,
        city: String,
        country: String,
        postalCode: String
    },
    userType: {
        type: String,
        enum: ['user', 'hafiz', 'student', 'admin'],
        default: 'user'
    },
    studentLevel: {
        type: String,
        enum: ['مبتدئ', 'متوسط', 'متقدم', 'عالم'],
        default: 'مبتدئ'
    },
    studentProgress: {
        type: Number,
        default: 0,
        min: 0,
        max: 100
    },
    hafizCertificate: {
        number: String,
        date: Date,
        verified: {
            type: Boolean,
            default: false
        }
    },
    istighfarCount: {
        type: Number,
        default: 0
    },
    totalSpent: {
        type: Number,
        default: 0
    },
    totalOrders: {
        type: Number,
        default: 0
    },
    wishlist: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Book'
    }],
    isActive: {
        type: Boolean,
        default: true
    },
    lastLogin: Date,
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

// Hash password before saving
userSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return next();
    
    try {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.password);
};

// Get user discount based on type
userSchema.methods.getDiscount = function() {
    switch(this.userType) {
        case 'hafiz':
            return 20; // 20% discount for hafiz
        case 'student':
            switch(this.studentLevel) {
                case 'مبتدئ': return 5;
                case 'متوسط': return 10;
                case 'متقدم': return 15;
                case 'عالم': return 20;
                default: return 0;
            }
        case 'admin':
            return 30; // 30% discount for admin
        default:
            return 0;
    }
};

module.exports = mongoose.model('User', userSchema);