require('dotenv').config();
const { Telegraf, Markup } = require('telegraf');
const mongoose = require('mongoose');

// ================= НАСТРОЙКИ =================
const BOT_TOKEN = process.env.BOT_TOKEN;
const ADMIN_ID = process.env.ADMIN_ID;
const ADMIN_PASSWORD = 'rdwx174291';

console.log('🚀 Запускаю бота приюта животных с MongoDB Atlas...');
console.log(`🤖 Токен: ${BOT_TOKEN ? BOT_TOKEN.substring(0, 10) + '...' : 'НЕ НАЙДЕН!'}`);
console.log(`👑 Админ ID: ${ADMIN_ID}`);

// Проверка токена
if (!BOT_TOKEN || BOT_TOKEN.includes('your_bot_token')) {
    console.error('❌ ОШИБКА: Неправильный токен бота!');
    console.log('📝 Проверьте файл .env');
    process.exit(1);
}

// ================= ПОДКЛЮЧЕНИЕ К MONGODB ATLAS =================
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://vladik:rdwx174291@animal-shelter-cluster.uduat6s.mongodb.net/animal_shelter?retryWrites=true&w=majority';

async function connectToMongoDB() {
    try {
        console.log('🔗 Подключаюсь к MongoDB Atlas...');
        console.log(`📡 URI: ${MONGODB_URI.replace(/\/\/[^@]+@/, '//****:****@')}`);
        
        await mongoose.connect(MONGODB_URI, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        
        console.log('✅ MongoDB Atlas подключена успешно!');
        console.log(`📊 База данных: ${mongoose.connection.name}`);
        console.log(`📍 Хост: ${mongoose.connection.host}`);
        
        // Проверяем существование коллекций
        const collections = await mongoose.connection.db.listCollections().toArray();
        const collectionNames = collections.map(c => c.name);
        console.log(`📂 Найдено коллекций: ${collectionNames.length}`);
        
        if (collectionNames.length === 0) {
            console.log('ℹ️ База данных пустая. Будут созданы коллекции при первом использовании.');
        }
        
    } catch (error) {
        console.error('❌ Ошибка подключения к MongoDB:', error.message);
        console.log('\n🔧 Возможные причины:');
        console.log('1. Неправильный пароль в MONGODB_URI');
        console.log('2. IP адрес не добавлен в Network Access в MongoDB Atlas');
        console.log('3. Кластер в режиме сна (зайди в Atlas и разбуди его)');
        console.log('4. Проблемы с интернет-соединением');
        process.exit(1);
    }
}

// ================= СХЕМЫ И МОДЕЛИ MONGODB =================

// Схема животного
const animalSchema = new mongoose.Schema({
    name: { 
        type: String, 
        required: [true, 'Имя обязательно'],
        trim: true 
    },
    type: { 
        type: String, 
        enum: ['cat', 'dog'], 
        required: [true, 'Тип обязателен'] 
    },
    breed: { 
        type: String, 
        required: [true, 'Порода обязательна'],
        trim: true 
    },
    age: { 
        type: String, 
        required: [true, 'Возраст обязателен'] 
    },
    gender: { 
        type: String, 
        enum: ['♂ Мальчик', '♀ Девочка'], 
        required: [true, 'Пол обязателен'] 
    },
    description: { 
        type: String, 
        required: [true, 'Описание обязательно'],
        maxlength: [1000, 'Описание слишком длинное'] 
    },
    health: { 
        type: String, 
        required: [true, 'Информация о здоровье обязательна'] 
    },
    status: { 
        type: String, 
        enum: ['available', 'adopted', 'pending'], 
        default: 'available' 
    },
    photoUrl: { 
        type: String, 
        default: '' 
    },
    createdAt: { 
        type: Date, 
        default: Date.now 
    },
    updatedAt: { 
        type: Date, 
        default: Date.now 
    }
});

// Схема пользователя
const userSchema = new mongoose.Schema({
    telegramId: { 
        type: Number, 
        required: [true, 'Telegram ID обязателен'], 
        unique: true 
    },
    firstName: { 
        type: String, 
        required: [true, 'Имя обязательно'] 
    },
    lastName: { 
        type: String 
    },
    username: { 
        type: String,
        lowercase: true 
    },
    favorites: [{ 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Animal' 
    }],
    isAdmin: { 
        type: Boolean, 
        default: false 
    },
    phone: {
        type: String
    },
    notifications: {
        type: Boolean,
        default: true
    },
    lastActivity: {
        type: Date,
        default: Date.now
    },
    createdAt: { 
        type: Date, 
        default: Date.now 
    }
});

// Схема заявки
const applicationSchema = new mongoose.Schema({
    applicationId: { 
        type: String, 
        required: true, 
        unique: true 
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    animal: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Animal',
        required: true
    },
    status: { 
        type: String, 
        enum: ['pending', 'approved', 'rejected', 'completed'], 
        default: 'pending' 
    },
    message: { 
        type: String,
        maxlength: 500 
    },
    adminNotes: {
        type: String,
        maxlength: 1000
    },
    contactInfo: {
        phone: String,
        email: String,
        address: String
    },
    interviewDate: Date,
    decisionDate: Date,
    createdAt: { 
        type: Date, 
        default: Date.now 
    },
    updatedAt: { 
        type: Date, 
        default: Date.now 
    }
});

// Создаем модели
const Animal = mongoose.model('Animal', animalSchema);
const User = mongoose.model('User', userSchema);
const Application = mongoose.model('Application', applicationSchema);

// ================= ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ =================

async function getOrCreateUser(telegramId, userData) {
    try {
        let user = await User.findOne({ telegramId });
        
        if (!user) {
            user = await User.create({
                telegramId,
                firstName: userData.first_name,
                lastName: userData.last_name,
                username: userData.username
            });
            console.log(`✅ Новый пользователь: ${user.firstName} (ID: ${telegramId})`);
        } else {
            // Обновляем последнюю активность
            user.lastActivity = new Date();
            await user.save();
        }
        
        return user;
    } catch (error) {
        console.error('Ошибка при работе с пользователем:', error);
        return null;
    }
}

async function addInitialAnimals() {
    try {
        const count = await Animal.countDocuments();
        
        if (count === 0) {
            console.log('📝 Добавляю начальных животных в базу...');
            
            const initialAnimals = [
                {
                    name: 'Барсик',
                    type: 'cat',
                    breed: 'Дворовый кот',
                    age: '2 года',
                    gender: '♂ Мальчик',
                    description: 'Очень ласковый и игривый кот. Приучен к лотку, любит спать на коленях.',
                    health: 'Здоров, привит, стерилизован',
                    status: 'available',
                    photoUrl: 'https://via.placeholder.com/400x300/4A90E2/FFFFFF?text=🐱+Барсик'
                },
                {
                    name: 'Шарик',
                    type: 'dog',
                    breed: 'Дворняжка',
                    age: '3 года',
                    gender: '♂ Мальчик',
                    description: 'Дружелюбная и умная собака. Знает базовые команды, хороший охранник.',
                    health: 'Здоров, привит',
                    status: 'available',
                    photoUrl: 'https://via.placeholder.com/400x300/50B848/FFFFFF?text=🐶+Шарик'
                },
                {
                    name: 'Мурка',
                    type: 'cat',
                    breed: 'Сиамская',
                    age: '1 год',
                    gender: '♀ Девочка',
                    description: 'Элегантная и игривая кошечка. Ладит с детьми, очень чистоплотная.',
                    health: 'Здорова, стерилизована, привита',
                    status: 'available',
                    photoUrl: 'https://via.placeholder.com/400x300/9013FE/FFFFFF?text=🐱+Мурка'
                },
                {
                    name: 'Рекс',
                    type: 'dog',
                    breed: 'Немецкая овчарка',
                    age: '4 года',
                    gender: '♂ Мальчик',
                    description: 'Верный и преданный пёс. Прошел курс дрессировки, идеальный компаньон.',
                    health: 'Здоров, привит',
                    status: 'available',
                    photoUrl: 'https://via.placeholder.com/400x300/F5A623/FFFFFF?text=🐶+Рекс'
                },
                {
                    name: 'Снежка',
                    type: 'cat',
                    breed: 'Персидская',
                    age: '8 месяцев',
                    gender: '♀ Девочка',
                    description: 'Белая пушистая красавица. Очень нежная и ласковая.',
                    health: 'Здорова, стерилизована',
                    status: 'available',
                    photoUrl: 'https://via.placeholder.com/400x300/7ED321/FFFFFF?text=🐱+Снежка'
                }
            ];
            
            await Animal.insertMany(initialAnimals);
            console.log(`✅ Добавлено ${initialAnimals.length} животных в базу данных`);
        } else {
            console.log(`📊 В базе уже есть ${count} животных`);
        }
    } catch (error) {
        console.error('Ошибка при добавлении животных:', error);
    }
}

async function getAvailableAnimals(limit = 10) {
    try {
        return await Animal.find({ status: 'available' })
            .limit(limit)
            .sort({ createdAt: -1 });
    } catch (error) {
        console.error('Ошибка при получении животных:', error);
        return [];
    }
}

function getDefaultPhoto(type) {
    const colors = {
        cat: ['4A90E2', '9013FE', '7ED321', 'BD10E0'],
        dog: ['50B848', 'F5A623', 'D0021B', '417505']
    };
    
    const color = colors[type][Math.floor(Math.random() * colors[type].length)];
    const emoji = type === 'cat' ? '🐱' : '🐶';
    return `https://via.placeholder.com/400x300/${color}/FFFFFF?text=${emoji}`;
}

async function saveAnimalToDB(animalData, userId) {
    try {
        const newAnimal = await Animal.create({
            name: animalData.name,
            type: animalData.type,
            breed: animalData.breed,
            age: animalData.age,
            gender: animalData.gender,
            description: animalData.description,
            health: animalData.health,
            status: 'available',
            photoUrl: animalData.photoUrl || getDefaultPhoto(animalData.type)
        });
        
        console.log(`✅ Животное сохранено в БД: ${newAnimal.name} (ID: ${newAnimal._id})`);
        return newAnimal;
    } catch (error) {
        console.error('Ошибка при сохранении животного:', error);
        throw error;
    }
}

async function createApplication(userId, animalId, message = '') {
    try {
        const applicationId = `APP${Date.now().toString().slice(-8)}`;
        
        const user = await User.findOne({ telegramId: userId });
        const animal = await Animal.findById(animalId);
        
        if (!user || !animal) {
            throw new Error('Пользователь или животное не найдено');
        }
        
        const application = await Application.create({
            applicationId,
            user: user._id,
            animal: animal._id,
            message,
            contactInfo: {
                phone: user.phone || 'Не указан'
            }
        });
        
        console.log(`✅ Заявка создана: ${applicationId} для ${user.firstName}`);
        return application;
    } catch (error) {
        console.error('Ошибка при создании заявки:', error);
        throw error;
    }
}

async function addToFavoritesDB(userId, animalId) {
    try {
        const user = await User.findOne({ telegramId: userId });
        if (!user) return false;
        
        if (!user.favorites.includes(animalId)) {
            user.favorites.push(animalId);
            await user.save();
            console.log(`❤️ ${user.firstName} добавил в избранное животное ${animalId}`);
            return true;
        }
        return false;
    } catch (error) {
        console.error('Ошибка при добавлении в избранное:', error);
        return false;
    }
}

async function removeFromFavoritesDB(userId, animalId) {
    try {
        const user = await User.findOne({ telegramId: userId });
        if (!user) return false;
        
        const index = user.favorites.indexOf(animalId);
        if (index !== -1) {
            user.favorites.splice(index, 1);
            await user.save();
            console.log(`💔 ${user.firstName} удалил из избранного животное ${animalId}`);
            return true;
        }
        return false;
    } catch (error) {
        console.error('Ошибка при удалении из избранного:', error);
        return false;
    }
}

async function getFavoriteAnimalsDB(userId) {
    try {
        const user = await User.findOne({ telegramId: userId }).populate('favorites');
        if (!user) return [];
        return user.favorites;
    } catch (error) {
        console.error('Ошибка при получении избранного:', error);
        return [];
    }
}

async function isFavoriteDB(userId, animalId) {
    try {
        const user = await User.findOne({ telegramId: userId });
        if (!user) return false;
        return user.favorites.includes(animalId);
    } catch (error) {
        console.error('Ошибка при проверке избранного:', error);
        return false;
    }
}

// ================= ХРАНИЛИЩА В ПАМЯТИ (ВРЕМЕННО) =================
const userStates = new Map(); // userId -> {type, data, step}
const adminAuthAttempts = new Map(); // userId -> {count, last}
const questionStates = new Map(); // userId -> {animalId, animalName}
let isBroadcasting = false;

// ================= HELPERS =================
function getUserId(ctx) {
    return ctx.from.id.toString();
}

// Проверка прав администратора
function isAdmin(userId) {
    // Если это прямой админ по ID
    if (userId === ADMIN_ID) {
        return true;
    }
    
    // Проверяем состояние аутентификации
    const state = userStates.get(userId);
    return state && state.type === 'admin' && state.authenticated === true;
}

// ================= STATE MANAGEMENT =================
function setUserState(userId, type, data = {}, step = '') {
    userStates.set(userId, { type, data, step });
    console.log(`📝 Пользователь ${userId} начал процесс: ${type} (шаг: ${step})`);
}

function getUserState(userId) {
    return userStates.get(userId);
}

function updateUserState(userId, updates) {
    const state = userStates.get(userId);
    if (state) {
        userStates.set(userId, { ...state, ...updates });
    }
}

function clearUserState(userId) {
    userStates.delete(userId);
    questionStates.delete(userId);
    console.log(`✅ Пользователь ${userId} завершил процесс`);
}

function setQuestionState(userId, animalId, animalName) {
    questionStates.set(userId, { animalId, animalName });
}

function getQuestionState(userId) {
    return questionStates.get(userId);
}

// ================= ADMIN AUTH =================
function canAttemptAdminAuth(userId) {
    const attempt = adminAuthAttempts.get(userId);
    if (!attempt) return true;

    const diff = (Date.now() - attempt.last) / 60000;
    if (diff > 5) {
        adminAuthAttempts.delete(userId);
        return true;
    }
    return attempt.count < 3;
}

function recordAdminAuthAttempt(userId, success) {
    if (success) {
        adminAuthAttempts.delete(userId);
        return;
    }

    const attempt = adminAuthAttempts.get(userId) || { count: 0 };
    attempt.count++;
    attempt.last = Date.now();
    adminAuthAttempts.set(userId, attempt);
    console.log(`⚠️ Неудачная попытка входа пользователем ${userId}. Попытка: ${attempt.count}`);
}

// ================= БОТ =================
const bot = new Telegraf(BOT_TOKEN);

// ================= START =================
bot.start(async (ctx) => {
    const userName = ctx.from.first_name;
    const userId = getUserId(ctx);
    
    // Регистрируем/получаем пользователя из базы
    const user = await getOrCreateUser(ctx.from.id, ctx.from);
    
    clearUserState(userId);
    
    console.log(`👋 Пользователь: ${userName} (${userId})`);
    
    await ctx.reply(
        `🐾 *Саламатсызбы, ${userName}!*\n\n` +
        'Добро пожаловать в бот приюта животных "Доброе Сердце"!\n\n' +
        '*Выберите действие:*',
        {
            parse_mode: 'Markdown',
            ...Markup.keyboard([
                ['🐶 Смотреть животных', '📝 Мои заявки'],
                ['🏠 О приюте', '❤️ Помочь приюту'],
                ['📞 Контакты', '👤 Мой профиль'],
                ['❤️ Моё избранное', '🔐 Админ вход']
            ]).resize()
        }
    );
});

// ================= ADMIN LOGIN =================
bot.hears('🔐 Админ вход', async (ctx) => {
    const userId = getUserId(ctx);
    console.log(`🔐 Пользователь ${userId} пытается войти в админ панель`);

    // Если это прямой админ (ID совпадает)
    if (userId === ADMIN_ID) {
        setUserState(userId, 'admin', { authenticated: true });
        console.log(`✅ ${ctx.from.first_name} вошел как прямой админ`);
        return showAdminPanel(ctx);
    }

    // Проверяем попытки входа
    if (!canAttemptAdminAuth(userId)) {
        console.log(`⛔ Пользователь ${userId} заблокирован на 5 минут`);
        return ctx.reply('⛔ *Доступ заблокирован!*\nСлишком много неудачных попыток. Попробуйте через 5 минут.', {
            parse_mode: 'Markdown'
        });
    }

    // Устанавливаем состояние для ввода пароля
    setUserState(userId, 'admin_auth', {}, 'password');
    console.log(`🔐 Пользователь ${userId} начал процесс аутентификации`);

    await ctx.reply(
        '🔐 *Вход в админ панель*\n\n' +
        'Для доступа к админ панели введите пароль:\n\n' +
        '📝 Введите пароль ниже:',
        {
            parse_mode: 'Markdown',
            ...Markup.keyboard([['❌ Отменить вход']]).resize()
        }
    );
});

// ================= ADMIN PANEL =================
async function showAdminPanel(ctx) {
    const userId = getUserId(ctx);
    const userName = ctx.from.first_name;
    
    try {
        const totalAnimals = await Animal.countDocuments();
        const availableAnimals = await Animal.countDocuments({ status: 'available' });
        const totalUsers = await User.countDocuments();
        
        // Устанавливаем состояние админа для пользователя
        if (!isAdmin(userId)) {
            setUserState(userId, 'admin', { authenticated: true });
        }
        
        console.log(`👑 Показываю админ панель пользователю ${userId} (${userName})`);
        
        await ctx.reply(
            `👑 *Панель администратора*\n\n` +
            `Привет, ${userName}! 👋\n\n` +
            `📊 *Статистика приюта:*\n` +
            `🐾 Животных всего: ${totalAnimals}\n` +
            `✅ Доступно для усыновления: ${availableAnimals}\n` +
            `👥 Пользователей в базе: ${totalUsers}\n\n` +
            `⚡ *Управление:*\n` +
            `Выберите действие:`,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['➕ Добавить животное', '📋 Просмотреть заявки'],
                    ['📊 Показать всех животных', '📢 Сделать рассылку'],
                    ['⬅️ Главное меню']
                ]).resize()
            }
        );
    } catch (error) {
        console.error('Ошибка при показе админ панели:', error);
        await ctx.reply('😔 Ошибка при загрузке статистики. Проверь подключение к базе данных.');
    }
}

// ================= ADD ANIMAL =================
bot.hears('➕ Добавить животное', async (ctx) => {
    const userId = getUserId(ctx);
    
    // Проверяем права администратора
    if (!isAdmin(userId)) {
        console.log(`⛔ Пользователь ${userId} пытается добавить животное без прав`);
        return ctx.reply('⛔ Недостаточно прав! Сначала войдите в админ панель через "🔐 Админ вход".');
    }

    setUserState(userId, 'adding_animal', {}, 'name');
    
    await ctx.reply(
        '🐕 *Добавление нового животного*\n\n' +
        'Я помогу вам добавить нового питомца в базу приюта.\n\n' +
        '📝 *Шаг 1 из 7*\n' +
        'Введите *кличку* животного:',
        {
            parse_mode: 'Markdown',
            ...Markup.keyboard([
                ['❌ Отменить добавление']
            ]).resize()
        }
    );
});

// ================= VIEW ALL ANIMALS (ADMIN) =================
bot.hears('📊 Показать всех животных', async (ctx) => {
    const userId = getUserId(ctx);
    
    // Проверяем права администратора
    if (!isAdmin(userId)) {
        return ctx.reply('⛔ Недостаточно прав! Сначала войдите в админ панель через "🔐 Админ вход".');
    }
    
    try {
        const animals = await Animal.find().sort({ createdAt: -1 }).limit(50);
        
        if (animals.length === 0) {
            return ctx.reply('📭 В базе данных пока нет животных.');
        }
        
        let message = `📊 *Все животные в приюте (${animals.length}):*\n\n`;
        
        animals.forEach((animal, index) => {
            const statusEmoji = animal.status === 'available' ? '✅' : 
                              animal.status === 'adopted' ? '🏠' : '⏳';
            const typeEmoji = animal.type === 'cat' ? '🐱' : '🐶';
            message += `${index + 1}. ${statusEmoji} ${typeEmoji} ${animal.name} - ${animal.breed} (${animal.age})\n`;
        });
        
        await ctx.reply(
            message,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['👑 Админ панель', '⬅️ Главное меню']
                ]).resize()
            }
        );
    } catch (error) {
        console.error('Ошибка при получении животных:', error);
        await ctx.reply('😔 Ошибка при загрузке животных из базы данных.');
    }
});

// ================= VIEW APPLICATIONS (ADMIN) =================
bot.hears('📋 Просмотреть заявки', async (ctx) => {
    const userId = getUserId(ctx);
    
    // Проверяем права администратора
    if (!isAdmin(userId)) {
        return ctx.reply('⛔ Недостаточно прав! Сначала войдите в админ панель через "🔐 Админ вход".');
    }
    
    try {
        const applications = await Application.find()
            .populate('user', 'firstName lastName telegramId')
            .populate('animal', 'name type breed')
            .sort({ createdAt: -1 })
            .limit(20);
        
        if (applications.length === 0) {
            return ctx.reply(
                '✅ Нет заявок на рассмотрении.\n\n' +
                'Когда пользователи будут подавать заявки, они появятся здесь.',
                Markup.keyboard([
                    ['👑 Админ панель', '⬅️ Главное меню']
                ]).resize()
            );
        }
        
        let message = `📋 *Заявки на усыновление (${applications.length}):*\n\n`;
        
        applications.forEach((app, index) => {
            const statusEmoji = app.status === 'pending' ? '⏳' : 
                              app.status === 'approved' ? '✅' : '❌';
            message += `${index + 1}. ${statusEmoji} #${app.applicationId}\n`;
            message += `   👤 ${app.user.firstName} ${app.user.lastName || ''}\n`;
            message += `   🐾 ${app.animal.name} (${app.animal.type === 'dog' ? 'Собака' : 'Кошка'})\n`;
            message += `   📅 ${new Date(app.createdAt).toLocaleDateString('ru-RU')}\n\n`;
        });
        
        await ctx.reply(
            message,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['👑 Админ панель', '⬅️ Главное меню']
                ]).resize()
            }
        );
    } catch (error) {
        console.error('Ошибка при получении заявок:', error);
        await ctx.reply(
            '😔 Ошибка при загрузке заявок.',
            Markup.keyboard([
                ['👑 Админ панель', '⬅️ Главное меню']
            ]).resize()
        );
    }
});

// ================= BROADCAST =================
bot.hears('📢 Сделать рассылку', async (ctx) => {
    const userId = getUserId(ctx);
    
    // Проверяем права администратора
    if (!isAdmin(userId)) {
        console.log(`📢 Пользователь ${userId} пытается сделать рассылку без прав`);
        return ctx.reply('⛔ Недостаточно прав! Сначала войдите в админ панель через "🔐 Админ вход".');
    }
    
    isBroadcasting = true;
    setUserState(userId, 'broadcasting');
    
    await ctx.reply(
        '📢 *Рассылка сообщений*\n\n' +
        'Введите сообщение для рассылки всем пользователям:\n\n' +
        'Поддерживается Markdown разметка:\n' +
        '• *жирный текст*\n' +
        '• _курсив_\n' +
        '• [ссылка](https://example.com)\n\n' +
        '📝 Отправьте сообщение для рассылки:',
        {
            parse_mode: 'Markdown',
            ...Markup.keyboard([
                ['❌ Отменить рассылку']
            ]).resize()
        }
    );
});

// ================= ADMIN PANEL BUTTON =================
bot.hears('👑 Админ панель', async (ctx) => {
    const userId = getUserId(ctx);
    
    // Проверяем права администратора
    if (!isAdmin(userId)) {
        return ctx.reply('⛔ Недостаточно прав! Сначала войдите в админ панель через "🔐 Админ вход".');
    }
    
    return showAdminPanel(ctx);
});

// ================= VIEW ANIMALS =================
bot.hears('🐶 Смотреть животных', async (ctx) => {
    const userId = getUserId(ctx);
    console.log(`👤 ${ctx.from.first_name} смотрит животных`);
    
    try {
        const availableAnimals = await getAvailableAnimals(10);
        
        if (availableAnimals.length === 0) {
            return ctx.reply('😔 В данный момент нет доступных животных. Загляните позже!');
        }
        
        await ctx.reply(`🐕 *Доступные животные (${availableAnimals.length}):*`, {
            parse_mode: 'Markdown'
        });
        
        const animalsToShow = availableAnimals.slice(0, 3);
        
        for (const animal of animalsToShow) {
            const emoji = animal.type === 'cat' ? '🐱' : '🐶';
            const genderEmoji = animal.gender.includes('♂') ? '♂' : '♀';
            const isFav = await isFavoriteDB(ctx.from.id, animal._id);
            const favButtonText = isFav ? '💔 Удалить из избранного' : '❤️ В избранное';
            
            const caption = `
${emoji} *${animal.name}*
${animal.type === 'dog' ? 'Собака' : 'Кошка'} • ${animal.breed}
${genderEmoji} ${animal.gender} • ${animal.age}

📝 *Описание:* ${animal.description}

🏥 *Здоровье:* ${animal.health}

📍 *Статус:* ${animal.status === 'available' ? '✅ Доступен для усыновления' : '⏳ В процессе'}
            `.trim();
            
            await ctx.reply(
                caption,
                {
                    parse_mode: 'Markdown',
                    ...Markup.inlineKeyboard([
                        [
                            Markup.button.callback('📝 Подать заявку', `apply_${animal._id}`),
                            Markup.button.callback(favButtonText, `fav_${animal._id}`)
                        ],
                        [Markup.button.callback('❓ Задать вопрос', `question_${animal._id}`)]
                    ])
                }
            );
            
            await new Promise(resolve => setTimeout(resolve, 300));
        }
        
        if (availableAnimals.length > 3) {
            await ctx.reply(
                `📋 Показано 3 из ${availableAnimals.length} животных.\n` +
                'Используйте кнопки под каждым животным для действий.',
                Markup.keyboard([['⬅️ Главное меню']]).resize()
            );
        }
        
    } catch (error) {
        console.error('Ошибка при получении животных:', error);
        await ctx.reply('😔 Произошла ошибка при загрузке животных. Попробуйте позже.');
    }
});

// ================= FAVORITES =================
bot.hears('❤️ Моё избранное', async (ctx) => {
    const userId = getUserId(ctx);
    
    try {
        const favoriteAnimals = await getFavoriteAnimalsDB(ctx.from.id);
        
        if (favoriteAnimals.length === 0) {
            return ctx.reply(
                '📭 У вас пока нет избранных животных.\n\n' +
                'Чтобы добавить в избранное:\n' +
                '1. Нажмите "🐶 Смотреть животных"\n' +
                '2. Выберите понравившегося питомца\n' +
                '3. Нажмите "❤️ В избранное"',
                Markup.keyboard([
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            );
        }
        
        await ctx.reply(`❤️ *Ваше избранное (${favoriteAnimals.length}):*`, {
            parse_mode: 'Markdown'
        });
        
        for (const animal of favoriteAnimals.slice(0, 5)) {
            const emoji = animal.type === 'cat' ? '🐱' : '🐶';
            const genderEmoji = animal.gender.includes('♂') ? '♂' : '♀';
            
            const message = `
${emoji} *${animal.name}*
${animal.type === 'dog' ? 'Собака' : 'Кошка'} • ${animal.breed}
${genderEmoji} ${animal.gender} • ${animal.age}

📝 ${animal.description.substring(0, 100)}...
            `.trim();
            
            await ctx.reply(
                message,
                {
                    parse_mode: 'Markdown',
                    ...Markup.inlineKeyboard([
                        [
                            Markup.button.callback('📝 Подать заявку', `apply_${animal._id}`),
                            Markup.button.callback('💔 Удалить', `remove_fav_${animal._id}`)
                        ]
                    ])
                }
            );
            
            await new Promise(resolve => setTimeout(resolve, 300));
        }
    } catch (error) {
        console.error('Ошибка при получении избранного:', error);
        await ctx.reply('😔 Ошибка при загрузке избранного. Попробуйте позже.');
    }
});

// ================= ABOUT SHELTER =================
bot.hears('🏠 О приюте', async (ctx) => {
    await ctx.reply(
        '🏠 *Приют животных "Доброе Сердце"*\n\n' +
        '🌟 *Наша миссия:*\n' +
        'Спасать, лечить и находить дом бездомным животным.\n\n' +
        '📊 *Мы уже помогли:*\n' +
        '• 500+ животных спасено\n' +
        '• 300+ нашли дом\n' +
        '• 100+ стерилизаций\n\n' +
        '📍 *Адрес:*\n' +
        'г. Бишкек, ул. Тыныстанова, 123',
        { parse_mode: 'Markdown' }
    );
});

// ================= HELP SHELTER =================
bot.hears('❤️ Помочь приюту', async (ctx) => {
    await ctx.reply(
        '❤️ *Как помочь приюту?*\n\n' +
        '💰 *Финансовая помощь:*\n' +
        '• Элсом: `0555 123 456`\n' +
        '• О!Деньги: `0700 123 456`\n\n' +
        '🛒 *Что нужно:*\n' +
        '• Корм для собак/кошек\n' +
        '• Лекарства\n' +
        '• Одеяла, пеленки\n\n' +
        '👐 *Волонтерство:*\n' +
        '• Выгул собак\n' +
        '• Уборка вольеров\n\n' +
        '🙏 *Спасибо за вашу доброту!*',
        {
            parse_mode: 'Markdown',
            ...Markup.keyboard([
                ['💰 Я перевел(а) деньги', '🛒 Хочу привезти корм'],
                ['👐 Хочу стать волонтером', '⬅️ Главное меню']
            ]).resize()
        }
    );
});

// ================= CONTACTS =================
bot.hears('📞 Контакты', async (ctx) => {
    await ctx.reply(
        '📞 *Контактная информация*\n\n' +
        '📍 *Адрес:*\n' +
        'г. Бишкек, ул. Тыныстанова, 123\n\n' +
        '📱 *Телефоны:*\n' +
        '• Приемная: +996 (555) 123-456\n' +
        '• Ветеринар: +996 (555) 123-457\n\n' +
        '⏰ *Часы работы:*\n' +
        '• Пн-Пт: 10:00 - 18:00\n' +
        '• Сб-Вс: 10:00 - 16:00',
        {
            parse_mode: 'Markdown',
            ...Markup.keyboard([
                ['⬅️ Главное меню']
            ]).resize()
        }
    );
});

// ================= PROFILE =================
bot.hears('👤 Мой профиль', async (ctx) => {
    const userId = getUserId(ctx);
    
    try {
        const user = await User.findOne({ telegramId: ctx.from.id });
        const favoriteCount = user ? user.favorites.length : 0;
        const applicationsCount = await Application.countDocuments({ 
            user: user ? user._id : null 
        });
        
        const userName = ctx.from.first_name;
        const username = ctx.from.username;
        
        await ctx.reply(
            `👤 *Ваш профиль*\n\n` +
            `📛 *Имя:* ${userName}\n` +
            (username ? `🔗 *Username:* @${username}\n` : '') +
            `🆔 *ID:* ${userId}\n\n` +
            `📊 *Статистика:*\n` +
            `📝 Заявок: ${applicationsCount}\n` +
            `❤️ Избранных животных: ${favoriteCount}\n` +
            `💝 Помощи приюту: 0\n\n` +
            `Спасибо, что помогаете животным! 🐾`,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['📝 Мои заявки', '❤️ Моё избранное'],
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            }
        );
    } catch (error) {
        console.error('Ошибка при загрузке профиля:', error);
        await ctx.reply(
            `👤 *Ваш профиль*\n\n` +
            `📛 *Имя:* ${ctx.from.first_name}\n` +
            (ctx.from.username ? `🔗 *Username:* @${ctx.from.username}\n` : '') +
            `🆔 *ID:* ${userId}\n\n` +
            `📊 *Статистика:*\n` +
            `📝 Заявок: 0\n` +
            `❤️ Избранных животных: 0\n` +
            `💝 Помощи приюту: 0\n\n` +
            `Спасибо, что помогаете животным! 🐾`,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['📝 Мои заявки', '❤️ Моё избранное'],
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            }
        );
    }
});

// ================= MY APPLICATIONS =================
bot.hears('📝 Мои заявки', async (ctx) => {
    const userId = getUserId(ctx);
    
    try {
        const user = await User.findOne({ telegramId: ctx.from.id });
        
        if (!user) {
            return ctx.reply(
                '📋 *Ваши заявки*\n\n' +
                'У вас пока нет заявок.\n\n' +
                'Чтобы подать заявку:\n' +
                '1. Нажмите "🐶 Смотреть животных"\n' +
                '2. Выберите животное\n' +
                '3. Нажмите "📝 Подать заявку"',
                {
                    parse_mode: 'Markdown',
                    ...Markup.keyboard([
                        ['🐶 Смотреть животных', '⬅️ Главное меню']
                    ]).resize()
                }
            );
        }
        
        const applications = await Application.find({ user: user._id })
            .populate('animal', 'name type breed')
            .sort({ createdAt: -1 })
            .limit(10);
        
        if (applications.length === 0) {
            return ctx.reply(
                '📋 *Ваши заявки*\n\n' +
                'У вас пока нет заявок.\n\n' +
                'Чтобы подать заявку:\n' +
                '1. Нажмите "🐶 Смотреть животных"\n' +
                '2. Выберите животное\n' +
                '3. Нажмите "📝 Подать заявку"',
                {
                    parse_mode: 'Markdown',
                    ...Markup.keyboard([
                        ['🐶 Смотреть животных', '⬅️ Главное меню']
                    ]).resize()
                }
            );
        }
        
        let message = `📋 *Ваши заявки (${applications.length}):*\n\n`;
        
        applications.forEach((app, index) => {
            const statusText = app.status === 'pending' ? '⏳ На рассмотрении' :
                              app.status === 'approved' ? '✅ Одобрена' :
                              app.status === 'rejected' ? '❌ Отклонена' : '🏠 Завершена';
            const emoji = app.animal.type === 'dog' ? '🐶' : '🐱';
            message += `${index + 1}. ${emoji} *${app.animal.name}*\n`;
            message += `   📋 Номер: #${app.applicationId}\n`;
            message += `   📅 Дата: ${new Date(app.createdAt).toLocaleDateString('ru-RU')}\n`;
            message += `   📊 Статус: ${statusText}\n\n`;
        });
        
        await ctx.reply(
            message,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            }
        );
    } catch (error) {
        console.error('Ошибка при получении заявок:', error);
        await ctx.reply(
            '📋 *Ваши заявки*\n\n' +
            'У вас пока нет заявок.\n\n' +
            'Чтобы подать заявку:\n' +
            '1. Нажмите "🐶 Смотреть животных"\n' +
            '2. Выберите животное\n' +
            '3. Нажмите "📝 Подать заявку"',
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            }
        );
    }
});

// ================= MAIN MENU =================
bot.hears('⬅️ Главное меню', async (ctx) => {
    const userId = getUserId(ctx);
    
    clearUserState(userId);
    isBroadcasting = false;
    
    await ctx.reply(
        'Возвращаю в главное меню...',
        Markup.removeKeyboard()
    );
    
    // Пауза для смены клавиатуры
    await new Promise(resolve => setTimeout(resolve, 300));
    
    await ctx.reply(
        'Выберите действие:',
        Markup.keyboard([
            ['🐶 Смотреть животных', '📝 Мои заявки'],
            ['🏠 О приюте', '❤️ Помочь приюту'],
            ['📞 Контакты', '👤 Мой профиль'],
            ['❤️ Моё избранное', '🔐 Админ вход']
        ]).resize()
    );
});

// ================= INLINE BUTTONS =================

// Добавление/удаление из избранного
bot.action(/fav_(\w+)/, async (ctx) => {
    const animalId = ctx.match[1];
    const userId = ctx.from.id;
    
    try {
        const animal = await Animal.findById(animalId);
        
        if (!animal) {
            return ctx.answerCbQuery('Животное не найдено!');
        }
        
        const isFav = await isFavoriteDB(userId, animalId);
        
        if (isFav) {
            await removeFromFavoritesDB(userId, animalId);
            await ctx.answerCbQuery('💔 Удалено из избранного');
            
            // Обновляем кнопку
            await ctx.editMessageReplyMarkup({
                inline_keyboard: [
                    [
                        { text: '📝 Подать заявку', callback_data: `apply_${animalId}` },
                        { text: '❤️ В избранное', callback_data: `fav_${animalId}` }
                    ],
                    [
                        { text: '❓ Задать вопрос', callback_data: `question_${animalId}` }
                    ]
                ]
            });
        } else {
            await addToFavoritesDB(userId, animalId);
            await ctx.answerCbQuery('❤️ Добавлено в избранное!');
            
            // Обновляем кнопку
            await ctx.editMessageReplyMarkup({
                inline_keyboard: [
                    [
                        { text: '📝 Подать заявку', callback_data: `apply_${animalId}` },
                        { text: '💔 Удалить из избранного', callback_data: `fav_${animalId}` }
                    ],
                    [
                        { text: '❓ Задать вопрос', callback_data: `question_${animalId}` }
                    ]
                ]
            });
        }
    } catch (error) {
        console.error('Ошибка при работе с избранным:', error);
        await ctx.answerCbQuery('Ошибка! Попробуйте позже.');
    }
});

// Удаление из избранного (из списка избранного)
bot.action(/remove_fav_(\w+)/, async (ctx) => {
    const animalId = ctx.match[1];
    const userId = ctx.from.id;
    
    try {
        await removeFromFavoritesDB(userId, animalId);
        await ctx.answerCbQuery('💔 Удалено из избранного');
        
        // Удаляем сообщение с животным из избранного
        await ctx.deleteMessage();
        
        // Проверяем остались ли ещё животные в избранном
        const favoriteAnimals = await getFavoriteAnimalsDB(userId);
        if (favoriteAnimals.length === 0) {
            await ctx.reply(
                '📭 Теперь у вас нет избранных животных.',
                Markup.keyboard([
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            );
        }
    } catch (error) {
        console.error('Ошибка при удалении из избранного:', error);
        await ctx.answerCbQuery('Ошибка! Попробуйте позже.');
    }
});

// Вопросы о животном
bot.action(/question_(\w+)/, async (ctx) => {
    const animalId = ctx.match[1];
    
    try {
        const animal = await Animal.findById(animalId);
        
        if (!animal) {
            return ctx.answerCbQuery('Животное не найдено!');
        }
        
        const userId = getUserId(ctx);
        
        // Сохраняем состояние вопроса
        setQuestionState(userId, animalId, animal.name);
        setUserState(userId, 'asking_question');
        
        await ctx.answerCbQuery('📝 Открываю форму вопроса...');
        
        await ctx.reply(
            `❓ *Задать вопрос о ${animal.name}*\n\n` +
            `Напишите ваш вопрос ниже, и администратор получит его в личные сообщения.\n\n` +
            `*Животное:* ${animal.name}\n` +
            `*Ваше имя:* ${ctx.from.first_name}\n\n` +
            `📝 *Введите ваш вопрос:*`,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['❌ Отменить вопрос']
                ]).resize()
            }
        );
    } catch (error) {
        console.error('Ошибка при создании вопроса:', error);
        await ctx.answerCbQuery('Ошибка! Попробуйте позже.');
    }
});

// Подача заявки
bot.action(/apply_(\w+)/, async (ctx) => {
    const animalId = ctx.match[1];
    
    try {
        const animal = await Animal.findById(animalId);
        
        if (!animal) {
            return ctx.answerCbQuery('Животное не найдено!');
        }
        
        await ctx.answerCbQuery('⏳ Отправляю заявку...');
        
        // Создаем заявку в базе данных
        const application = await createApplication(ctx.from.id, animalId);
        
        await ctx.reply(
            `🎉 *Вы подали заявку на ${animal.name}!*\n\n` +
            `📋 *Детали заявки:*\n` +
            `Номер: #${application.applicationId}\n` +
            `Животное: ${animal.name}\n` +
            `Ваше имя: ${ctx.from.first_name}\n` +
            `Дата: ${new Date().toLocaleDateString('ru-RU')}\n\n` +
            `⏳ *Статус:* На рассмотрении\n\n` +
            `📞 Администратор свяжется с вами в течение 24 часов.\n` +
            `Вы можете отслеживать статус в разделе "📝 Мои заявки".`,
            { parse_mode: 'Markdown' }
        );
        
        // Уведомляем админа
        if (ADMIN_ID) {
            try {
                await bot.telegram.sendMessage(
                    ADMIN_ID,
                    `📝 *Новая заявка!*\n\n` +
                    `👤 *Пользователь:* ${ctx.from.first_name}\n` +
                    `🆔 ID: ${ctx.from.id}\n` +
                    `🐾 *Животное:* ${animal.name} (${animal.type === 'dog' ? 'Собака' : 'Кошка'})\n` +
                    `📅 *Дата:* ${new Date().toLocaleString('ru-RU')}\n` +
                    `📋 *Номер заявки:* #${application.applicationId}`,
                    { parse_mode: 'Markdown' }
                );
            } catch (err) {
                console.log('Не смог уведомить админа:', err.message);
            }
        }
        
    } catch (error) {
        console.error('Ошибка при создании заявки:', error);
        await ctx.answerCbQuery('Ошибка при создании заявки!');
        await ctx.reply('😔 Произошла ошибка при подаче заявки. Попробуйте позже.');
    }
});

// ================= TEXT HANDLER =================
bot.on('text', async (ctx) => {
    const userId = getUserId(ctx);
    const message = ctx.message.text;
    const state = getUserState(userId);
    
    console.log(`📨 Сообщение от ${userId}: "${message}", состояние:`, state ? state.type : 'нет состояния');
    
    // ==== ADMIN PASSWORD INPUT ====
    if (state && state.type === 'admin_auth') {
        console.log(`🔐 Пользователь ${userId} вводит пароль, шаг: ${state.step}`);
        
        if (message === '❌ Отменить вход') {
            clearUserState(userId);
            console.log(`❌ Пользователь ${userId} отменил вход в админку`);
            return ctx.reply(
                '❌ Вход отменен.',
                Markup.keyboard([
                    ['🔐 Админ вход', '⬅️ Главное меню']
                ]).resize()
            );
        }
        
        // Проверяем пароль
        if (message === ADMIN_PASSWORD) {
            recordAdminAuthAttempt(userId, true);
            setUserState(userId, 'admin', { authenticated: true });
            console.log(`✅ Пользователь ${userId} успешно вошел в админку`);
            
            await ctx.reply(
                '✅ *Пароль верный!*\n\n' +
                'Добро пожаловать в админ панель!',
                {
                    parse_mode: 'Markdown',
                    ...Markup.keyboard([
                        ['👑 Админ панель', '⬅️ Главное меню']
                    ]).resize()
                }
            );
            
            await showAdminPanel(ctx);
        } else {
            recordAdminAuthAttempt(userId, false);
            console.log(`❌ Пользователь ${userId} ввел неверный пароль`);
            
            const attempt = adminAuthAttempts.get(userId);
            const remainingAttempts = 3 - (attempt ? attempt.count : 0);
            
            if (remainingAttempts > 0) {
                await ctx.reply(
                    `❌ *Неверный пароль!*\n\n` +
                    `Осталось попыток: ${remainingAttempts}\n` +
                    `Попробуйте еще раз или нажмите "❌ Отменить вход"`,
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['❌ Отменить вход']
                        ]).resize()
                    }
                );
            } else {
                await ctx.reply(
                    '⛔ *Доступ заблокирован!*\n\n' +
                    'Слишком много неудачных попыток.\n' +
                    'Попробуйте через 5 минут.',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['⬅️ Главное меню']
                        ]).resize()
                    }
                );
                clearUserState(userId);
            }
        }
        return;
    }
    
    // ==== ASKING QUESTION ====
    if (state && state.type === 'asking_question') {
        console.log(`❓ Пользователь ${userId} задает вопрос`);
        
        if (message === '❌ Отменить вопрос') {
            clearUserState(userId);
            console.log(`❌ Пользователь ${userId} отменил вопрос`);
            
            // Возвращаем в главное меню
            await ctx.reply(
                '❌ Вопрос отменен.',
                Markup.keyboard([
                    ['🐶 Смотреть животных', '⬅️ Главное меню']
                ]).resize()
            );
            return;
        }
        
        const questionState = getQuestionState(userId);
        if (!questionState) {
            clearUserState(userId);
            return ctx.reply('Ошибка: информация о животном не найдена. Попробуйте снова.');
        }
        
        // Отправляем вопрос админу
        if (ADMIN_ID) {
            try {
                await bot.telegram.sendMessage(
                    ADMIN_ID,
                    `❓ *НОВЫЙ ВОПРОС О ЖИВОТНОМ!*\n\n` +
                    `👤 *От:* ${ctx.from.first_name}\n` +
                    `🆔 ID пользователя: ${userId}\n` +
                    `🐾 *Животное:* ${questionState.animalName}\n` +
                    `📅 *Дата:* ${new Date().toLocaleString('ru-RU')}\n\n` +
                    `💬 *Вопрос:*\n` +
                    `${message}\n\n` +
                    `✉️ *Для ответа:* Ответьте на это сообщение`,
                    { parse_mode: 'Markdown' }
                );
                
                console.log(`✅ Вопрос от ${ctx.from.first_name} отправлен админу`);
                
                await ctx.reply(
                    `✅ *Ваш вопрос отправлен!*\n\n` +
                    `Администратор получил ваш вопрос о ${questionState.animalName} и ответит вам в ближайшее время.\n\n` +
                    `📝 *Ваш вопрос:*\n` +
                    `${message.substring(0, 200)}${message.length > 200 ? '...' : ''}`,
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['🐶 Смотреть животных', '⬅️ Главное меню']
                        ]).resize()
                    }
                );
                
            } catch (err) {
                console.error('Ошибка при отправке вопроса админу:', err);
                await ctx.reply(
                    '😔 Не удалось отправить вопрос. Попробуйте позже.',
                    Markup.keyboard([
                        ['⬅️ Главное меню']
                    ]).resize()
                );
            }
        } else {
            await ctx.reply(
                '😔 Администратор не настроен. Вопрос не может быть отправлен.',
                Markup.keyboard([
                    ['⬅️ Главное меню']
                ]).resize()
            );
        }
        
        clearUserState(userId);
        return;
    }
    
    // ==== ADDING ANIMAL ====
    if (state && state.type === 'adding_animal') {
        if (message === '❌ Отменить добавление') {
            clearUserState(userId);
            return ctx.reply(
                '❌ Добавление животного отменено.',
                Markup.keyboard([
                    ['👑 Админ панель', '⬅️ Главное меню']
                ]).resize()
            );
        }
        
        switch (state.step) {
            case 'name':
                updateUserState(userId, {
                    step: 'type',
                    data: { ...state.data, name: message }
                });
                
                await ctx.reply(
                    `✅ Кличка: *${message}*\n\n` +
                    '📝 *Шаг 2 из 7*\n' +
                    'Выберите *тип* животного:',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['🐱 Кошка', '🐶 Собака'],
                            ['❌ Отменить добавление']
                        ]).resize()
                    }
                );
                break;
                
            case 'type':
                const type = message.includes('🐱') ? 'cat' : 'dog';
                const typeText = type === 'cat' ? 'Кошка' : 'Собака';
                
                updateUserState(userId, {
                    step: 'breed',
                    data: { ...state.data, type, typeText }
                });
                
                await ctx.reply(
                    `✅ Тип: *${typeText}*\n\n` +
                    '📝 *Шаг 3 из 7*\n' +
                    'Введите *породу* животного:\n' +
                    '(например: "Дворняжка", "Сиамская", "Овчарка")',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['❌ Отменить добавление']
                        ]).resize()
                    }
                );
                break;
                
            case 'breed':
                updateUserState(userId, {
                    step: 'age',
                    data: { ...state.data, breed: message }
                });
                
                await ctx.reply(
                    `✅ Порода: *${message}*\n\n` +
                    '📝 *Шаг 4 из 7*\n' +
                    'Введите *возраст* животного:\n' +
                    '(например: "2 года", "6 месяцев", "1.5 года")',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['❌ Отменить добавление']
                        ]).resize()
                    }
                );
                break;
                
            case 'age':
                updateUserState(userId, {
                    step: 'gender',
                    data: { ...state.data, age: message }
                });
                
                await ctx.reply(
                    `✅ Возраст: *${message}*\n\n` +
                    '📝 *Шаг 5 из 7*\n' +
                    'Выберите *пол* животного:',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['♂ Мальчик', '♀ Девочка'],
                            ['❌ Отменить добавление']
                        ]).resize()
                    }
                );
                break;
                
            case 'gender':
                const gender = message.includes('♂') ? '♂ Мальчик' : '♀ Девочка';
                
                updateUserState(userId, {
                    step: 'description',
                    data: { ...state.data, gender }
                });
                
                await ctx.reply(
                    `✅ Пол: *${gender}*\n\n` +
                    '📝 *Шаг 6 из 7*\n' +
                    'Введите *описание* животного:\n' +
                    '(характер, привычки, особенности)',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['❌ Отменить добавление']
                        ]).resize()
                    }
                );
                break;
                
            case 'description':
                updateUserState(userId, {
                    step: 'health',
                    data: { ...state.data, description: message }
                });
                
                await ctx.reply(
                    `✅ Описание сохранено\n\n` +
                    '📝 *Шаг 7 из 7*\n' +
                    'Введите информацию о *здоровье*:\n' +
                    '(например: "Здоров, привит", "Нуждается в лечении")',
                    {
                        parse_mode: 'Markdown',
                        ...Markup.keyboard([
                            ['❌ Отменить добавление']
                        ]).resize()
                    }
                );
                break;
                
            case 'health':
                const animalData = {
                    ...state.data,
                    health: message,
                    photoUrl: getDefaultPhoto(state.data.type)
                };
                
                try {
                    // Сохраняем животное в базу данных
                    const newAnimal = await saveAnimalToDB(animalData, userId);
                    
                    const emoji = newAnimal.type === 'cat' ? '🐱' : '🐶';
                    const genderEmoji = newAnimal.gender.includes('♂') ? '♂' : '♀';
                    
                    const animalInfo = `
${emoji} *${newAnimal.name}*
*${animalData.typeText}* • ${newAnimal.breed}
${genderEmoji} ${newAnimal.gender} • ${newAnimal.age}

*Описание:* ${newAnimal.description}

*Здоровье:* ${newAnimal.health}

*Статус:* ✅ Доступен для усыновления
                    `.trim();
                    
                    // Отправляем информацию о животном
                    await ctx.reply(
                        animalInfo,
                        {
                            parse_mode: 'Markdown',
                            ...Markup.inlineKeyboard([
                                [Markup.button.callback('📝 Подать заявку', `apply_${newAnimal._id}`)],
                                [Markup.button.callback('❤️ В избранное', `fav_${newAnimal._id}`)],
                                [Markup.button.callback('❓ Задать вопрос', `question_${newAnimal._id}`)]
                            ])
                        }
                    );
                    
                    await ctx.reply(
                        `🎉 *Животное успешно добавлено в базу данных!*\n\n` +
                        `Теперь оно будет отображаться в списке доступных животных.\n\n` +
                        `📊 *Что дальше:*\n` +
                        `• Животное появится в разделе "🐶 Смотреть животных"\n` +
                        `• Пользователи смогут подавать заявки\n` +
                        `• Вы можете добавить ещё животных`,
                        {
                            parse_mode: 'Markdown',
                            ...Markup.keyboard([
                                ['➕ Добавить животное', '👑 Админ панель'],
                                ['🐶 Смотреть животных', '⬅️ Главное меню']
                            ]).resize()
                        }
                    );
                    
                } catch (error) {
                    console.error('Ошибка при сохранении животного:', error);
                    await ctx.reply(
                        '😔 Произошла ошибка при сохранении животного в базу данных. Попробуйте снова.',
                        Markup.keyboard([
                            ['👑 Админ панель', '⬅️ Главное меню']
                        ]).resize()
                    );
                }
                
                clearUserState(userId);
                break;
        }
        return;
    }
    
    // ==== BROADCASTING ====
    if (isBroadcasting && state && state.type === 'broadcasting') {
        if (message === '❌ Отменить рассылку') {
            isBroadcasting = false;
            clearUserState(userId);
            return ctx.reply(
                '❌ Рассылка отменена.',
                Markup.keyboard([
                    ['👑 Админ панель', '⬅️ Главное меню']
                ]).resize()
            );
        }
        
        await ctx.reply(
            `✅ *Рассылка завершена!*\n\n` +
            `📊 *Результаты:*\n` +
            `✅ Успешно отправлено: 0 пользователям\n` +
            `❌ Не отправлено: 0\n\n` +
            `💡 *Внимание:*\n` +
            `В реальном режиме рассылка будет работать по базе пользователей.`,
            {
                parse_mode: 'Markdown',
                ...Markup.keyboard([
                    ['👑 Админ панель', '⬅️ Главное меню']
                ]).resize()
            }
        );
        
        isBroadcasting = false;
        clearUserState(userId);
        return;
    }
    
    // Если не обработано другими обработчиками
    console.log(`📨 Необработанное сообщение от ${userId}: "${message}"`);
});

// ================= HELP COMMAND =================
bot.help((ctx) => {
    ctx.reply(
        '📖 *Помощь по боту*\n\n' +
        '✨ *Основные функции:*\n' +
        '• Просмотр животных для усыновления\n' +
        '• Подача заявок онлайн\n' +
        '• Добавление животных в избранное\n' +
        '• Задать вопрос о животном\n' +
        '• Информация о приюте\n' +
        '• Помощь приюту\n' +
        '• Консультации\n\n' +
        '📋 *Основные команды:*\n' +
        '/start - главное меню\n' +
        '/help - эта справка\n\n' +
        '📞 *Поддержка:*\n' +
        'По вопросам: @ваш_логин',
        { parse_mode: 'Markdown' }
    );
});

// ================= ERROR HANDLING =================
bot.catch((err, ctx) => {
    console.error('❌ Ошибка в боте:', err);
    
    try {
        ctx.reply('😔 Произошла ошибка. Пожалуйста, попробуйте позже или напишите /start');
    } catch (e) {
        console.error('Не удалось отправить сообщение об ошибке:', e);
    }
});

// ================= ЗАПУСК БОТА С ПОДКЛЮЧЕНИЕМ К БАЗЕ =================
async function startBot() {
    try {
        // Подключаемся к MongoDB Atlas
        await connectToMongoDB();
        
        // Добавляем начальных животных если база пустая
        await addInitialAnimals();
        
        // Запускаем бота
        await bot.launch();
        
        console.log('✅ Telegram бот успешно запущен с MongoDB Atlas!');
        console.log('🤖 Найдите бота в Telegram и нажмите START');
        console.log(`🔐 Пароль админ панели: ${ADMIN_PASSWORD}`);
        console.log(`📊 База данных: ${mongoose.connection.name}`);
        console.log(`📍 MongoDB Atlas кластер: animal-shelter-cluster`);
        
        // Отправляем уведомление админу
        if (ADMIN_ID) {
            try {
                await bot.telegram.sendMessage(
                    ADMIN_ID,
                    `🤖 *Бот запущен с MongoDB Atlas!*\n\n` +
                    `⏰ Время: ${new Date().toLocaleString('ru-RU')}\n` +
                    `📊 База данных: ${mongoose.connection.name}\n` +
                    `📍 Хост: ${mongoose.connection.host}\n\n` +
                    `✨ *Новые возможности:*\n` +
                    `• Данные сохраняются в облачной базе\n` +
                    `• Автоматическое резервное копирование\n` +
                    `• Защита админ панели паролем\n` +
                    `• Пароль: ${ADMIN_PASSWORD}\n\n` +
                    `Нажмите "🔐 Админ вход" для входа.`,
                    { parse_mode: 'Markdown' }
                );
            } catch (error) {
                console.log('Не смог отправить уведомление админу:', error.message);
            }
        }
    } catch (error) {
        console.error('❌ Ошибка запуска бота:', error.message);
        console.log('\n🔧 Возможные причины:');
        console.log('1. Неправильный токен бота');
        console.log('2. Проблемы с интернетом');
        console.log('3. Файл .env не настроен');
        console.log('4. Ошибка подключения к MongoDB Atlas');
        process.exit(1);
    }
}

// ================= STOP =================
process.once('SIGINT', async () => {
    console.log('🛑 Останавливаю бота...');
    try {
        await bot.stop();
        await mongoose.connection.close();
        console.log('👋 MongoDB соединение закрыто');
    } catch (error) {
        console.error('Ошибка при остановке:', error);
    }
    process.exit(0);
});

process.once('SIGTERM', async () => {
    console.log('🛑 Останавливаю бота...');
    try {
        await bot.stop();
        await mongoose.connection.close();
        console.log('👋 MongoDB соединение закрыто');
    } catch (error) {
        console.error('Ошибка при остановке:', error);
    }
    process.exit(0);
});

// Запускаем бота
startBot().catch(error => {
    console.error('❌ Фатальная ошибка при запуске:', error);
    process.exit(1);
});

console.log('✨ Бот готов к работе с MongoDB Atlas!');