const mongoose = require('mongoose');
const Book = require('../models/Book');
const Category = require('../models/Category');
const User = require('../models/User');
const Scholar = require('../models/Scholar');

const seedDatabase = async () => {
    try {
        // Clear existing data
        await Book.deleteMany({});
        await Category.deleteMany({});
        await User.deleteMany({ email: { $ne: 'admin@noorlibrary.com' } });
        await Scholar.deleteMany({});

        // Create categories
        const categories = [
            { name: 'عقيدة', arabicName: 'العقيدة', icon: 'fas fa-star-and-crescent', color: '#1a472a', order: 1 },
            { name: 'فقه', arabicName: 'الفقه', icon: 'fas fa-balance-scale-right', color: '#2c3e50', order: 2 },
            { name: 'حديث', arabicName: 'الحديث النبوي', icon: 'fas fa-book', color: '#e74c3c', order: 3 },
            { name: 'تفسير', arabicName: 'التفسير', icon: 'fas fa-book-quran', color: '#3498db', order: 4 },
            { name: 'سيرة', arabicName: 'السيرة النبوية', icon: 'fas fa-history', color: '#16a085', order: 5 },
            { name: 'نساء', arabicName: 'قسم النساء', icon: 'fas fa-female', color: '#9b59b6', order: 6 },
            { name: 'قرآن', arabicName: 'علوم القرآن', icon: 'fas fa-quran', color: '#2980b9', order: 7 },
            { name: 'أخلاق', arabicName: 'الأخلاق والتربية', icon: 'fas fa-heart', color: '#e67e22', order: 8 },
            { name: 'تاريخ', arabicName: 'التاريخ الإسلامي', icon: 'fas fa-landmark', color: '#8e44ad', order: 9 },
            { name: 'لغة', arabicName: 'اللغة العربية', icon: 'fas fa-language', color: '#27ae60', order: 10 }
        ];

        await Category.insertMany(categories);

        // Create scholars
        const scholars = [
            { name: 'ابن تيمية', arabicName: 'ابن تيمية', era: 'متأخر', specialization: ['عقيدة', 'فقه', 'تفسير'] },
            { name: 'ابن القيم', arabicName: 'ابن القيم', era: 'متأخر', specialization: ['عقيدة', 'فقه', 'تفسير'] },
            { name: 'النووي', arabicName: 'النووي', era: 'متأخر', specialization: ['فقه', 'حديث'] },
            { name: 'ابن حجر', arabicName: 'ابن حجر', era: 'متأخر', specialization: ['حديث'] },
            { name: 'ابن كثير', arabicName: 'ابن كثير', era: 'متأخر', specialization: ['تفسير', 'تاريخ'] },
            { name: 'ابن باز', arabicName: 'ابن باز', era: 'معاصر', specialization: ['فقه', 'عقيدة'] },
            { name: 'ابن عثيمين', arabicName: 'ابن عثيمين', era: 'معاصر', specialization: ['فقه', 'عقيدة'] },
            { name: 'أم سلمة', arabicName: 'أم سلمة', era: 'معاصر', specialization: ['نساء', 'فقه'] },
            { name: 'السيوطي', arabicName: 'السيوطي', era: 'متأخر', specialization: ['تفسير', 'حديث', 'لغة'] },
            { name: 'الغزالي', arabicName: 'الغزالي', era: 'متقدم', specialization: ['أخلاق', 'فقه'] }
        ];

        const createdScholars = await Scholar.insertMany(scholars);

        // Create sample books (20 books for demonstration)
        const sampleBooks = [
            {
                title: "العقيدة الواسطية",
                author: "ابن تيمية",
                category: "عقيدة",
                level: "متوسط",
                price: 120,
                originalPrice: 130,
                discount: 8,
                description: "رسالة في عقيدة أهل السنة والجماعة كتبها شيخ الإسلام ابن تيمية.",
                stock: 15,
                scholarId: createdScholars[0]._id,
                rating: 4.8,
                isFeatured: true
            },
            {
                title: "فتح الباري",
                author: "ابن حجر",
                category: "حديث",
                level: "متقدم",
                price: 350,
                description: "شرح صحيح البخاري للإمام ابن حجر العسقلاني.",
                stock: 8,
                scholarId: createdScholars[3]._id,
                rating: 4.9,
                isFeatured: true
            },
            // Add more sample books here...
        ];

        await Book.insertMany(sampleBooks);

        // Update category books count
        for (const category of categories) {
            const count = await Book.countDocuments({ category: category.name });
            await Category.findOneAndUpdate(
                { name: category.name },
                { booksCount: count }
            );
        }

        console.log('✅ Database seeded successfully');
    } catch (error) {
        console.error('❌ Error seeding database:', error);
    }
};

module.exports = seedDatabase;