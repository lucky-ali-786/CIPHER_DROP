import 'dotenv/config';
import  app from './app.js';
import connectDB from './db/conect.db.js';
const PORT = process.env.PORT || 8000;

const startServer = async () => {
    try {
        // 1. Connect to MongoDB Replica Set
        await connectDB();
        console.log('✅ [API Server] MongoDB Replica Set connected.');

        // 2. Start Express API
        const server = app.listen(PORT, () => {
            console.log(`🚀 [API Server] CipherDrop listening on port ${PORT}`);
        });

        // 3. Graceful Shutdown Handler
        const shutdown = () => {
            console.log('🛑 [API Server] Shutting down gracefully...');
            server.close(() => {
                console.log('✅ [API Server] Closed HTTP connections.');
                process.exit(0);
            });
        };

        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);

    } catch (error) {
        console.error('❌ [API Server] Failed to start server:', error.message);
        process.exit(1);
    }
};

startServer();