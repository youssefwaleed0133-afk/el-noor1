#!/bin/bash
echo "🚀 بدء تشغيل مكتبة النور..."

# الألوان للجمالية
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}📦 تثبيت اعتماديات الباك إند...${NC}"
cd backend
npm install

echo -e "${YELLOW}🔧 تشغيل الباك إند...${NC}"
npm start &

echo -e "${YELLOW}⏳ انتظار 3 ثوانٍ حتى يبدأ السيرفر...${NC}"
sleep 3

echo -e "${YELLOW}🌱 إضافة بيانات تجريبية...${NC}"
curl -X POST http://localhost:5000/api/seed

echo -e "${GREEN}"
echo "========================================"
echo "✅ النظام يعمل بنجاح!"
echo "========================================"
echo -e "${NC}"
echo "🌐 افتح الملفات التالية:"
echo "1. Frontend: افتح ملف index.html في متصفحك"
echo "2. Backend: http://localhost:5000"
echo "3. API الكتب: http://localhost:5000/api/books"
echo ""
echo "🔧 للإيقاف: اضغط Ctrl+C في هذه النافذة"
echo ""

# البقاء مفتوحاً
wait