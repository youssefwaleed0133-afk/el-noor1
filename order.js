const mongoose = require('mongoose');

const orderSchema = new mongoose.Schema({
    orderNumber: {
        type: String,
        unique: true,
        required: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    items: [{
        book: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Book',
            required: true
        },
        title: String,
        price: Number,
        quantity: {
            type: Number,
            required: true,
            min: 1
        },
        total: Number
    }],
    shippingAddress: {
        name: String,
        phone: String,
        street: String,
        city: String,
        country: String,
        postalCode: String,
        notes: String
    },
    subtotal: {
        type: Number,
        required: true,
        min: 0
    },
    discount: {
        type: Number,
        default: 0,
        min: 0
    },
    discountType: {
        type: String,
        enum: ['user', 'hafiz', 'student', 'promo', 'istighfar', 'other'],
        default: 'user'
    },
    shippingCost: {
        type: Number,
        default: 0,
        min: 0
    },
    total: {
        type: Number,
        required: true,
        min: 0
    },
    paymentMethod: {
        type: String,
        enum: ['cash', 'credit_card', 'bank_transfer', 'vodafone_cash', 'instapay'],
        default: 'cash'
    },
    paymentStatus: {
        type: String,
        enum: ['pending', 'paid', 'failed', 'refunded'],
        default: 'pending'
    },
    paymentId: String,
    orderStatus: {
        type: String,
        enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'],
        default: 'pending'
    },
    trackingNumber: String,
    shippingCompany: String,
    estimatedDelivery: Date,
    deliveredAt: Date,
    notes: String,
    istighfarCount: {
        type: Number,
        default: 0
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

// Generate order number before saving
orderSchema.pre('save', async function(next) {
    if (!this.orderNumber) {
        const date = new Date();
        const year = date.getFullYear().toString().slice(-2);
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        
        // Get last order number
        const lastOrder = await this.constructor.findOne(
            { orderNumber: { $regex: `^ORD${year}${month}${day}` } },
            { orderNumber: 1 },
            { sort: { orderNumber: -1 } }
        );
        
        let sequence = '001';
        if (lastOrder) {
            const lastSeq = parseInt(lastOrder.orderNumber.slice(-3));
            sequence = (lastSeq + 1).toString().padStart(3, '0');
        }
        
        this.orderNumber = `ORD${year}${month}${day}${sequence}`;
    }
    next();
});

module.exports = mongoose.model('Order', orderSchema);