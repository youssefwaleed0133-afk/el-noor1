const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    try {
        const token = req.headers.authorization?.split(' ')[1];

        if (!token) {
            return res.status(401).json({ 
                success: false, 
                message: 'رمز الوصول مطلوب' 
            });
        }

        const decoded = jwt.verify(
            token, 
            process.env.JWT_SECRET || 'your-secret-key'
        );

        req.user = {
            userId: decoded.userId,
            userType: decoded.userType
        };

        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({ 
                success: false, 
                message: 'رمز الوصول غير صالح' 
            });
        }
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({ 
                success: false, 
                message: 'رمز الوصول منتهي الصلاحية' 
            });
        }
        console.error('Auth middleware error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'حدث خطأ في المصادقة' 
        });
    }
};

const adminMiddleware = (req, res, next) => {
    if (req.user.userType !== 'admin') {
        return res.status(403).json({ 
            success: false, 
            message: 'غير مصرح لك' 
        });
    }
    next();
};

module.exports = { authMiddleware, adminMiddleware };