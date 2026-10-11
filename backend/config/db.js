const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

const provisionAdmin = async () => {
    const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.warn("Admin account not provisioned. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in backend/.env.");
        return;
    }

    const email = ADMIN_EMAIL.trim().toLowerCase();
    const password = await bcrypt.hash(ADMIN_PASSWORD, 12);
    await User.findOneAndUpdate(
        { email },
        { $set: { name: ADMIN_NAME.trim(), email, password, role: "admin" } },
        { upsert: true, returnDocument: "after", runValidators: true, setDefaultsOnInsert: true }
    );
    console.log(`Admin account ready: ${email}`);
};

const connectDB = async () => {
    try {
        const conn = await mongoose.connect(process.env.MONGO_URI);

        console.log(`MongoDB connected: ${conn.connection.host}`);
        await provisionAdmin();
    } catch (error) {
        console.error("MongoDB connection failed:");
        console.error(error.message);

        process.exit(1);
    }
};

module.exports = connectDB;
