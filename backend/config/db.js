const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const dns = require("node:dns");
const User = require("../models/User");

const resolveAtlasSrv = async (mongoUri) => {
    if (!mongoUri.startsWith("mongodb+srv://")) return;
    let hostname;
    try {
        hostname = new URL(mongoUri).hostname;
    } catch {
        throw new Error("MONGO_URI is not a valid MongoDB SRV connection URL");
    }
    const srvName = `_mongodb._tcp.${hostname}`;
    try {
        await dns.promises.resolveSrv(srvName);
        return;
    } catch (systemDnsError) {
        const fallbackServers = (process.env.MONGODB_DNS_SERVERS || "8.8.8.8,1.1.1.1")
            .split(",")
            .map((server) => server.trim())
            .filter(Boolean);
        if (!fallbackServers.length) {
            throw new Error(`System DNS could not resolve MongoDB Atlas (${systemDnsError.code || "DNS error"}). Set MONGODB_DNS_SERVERS to reachable DNS resolver IPs or repair the machine's DNS settings.`);
        }
        try {
            dns.setServers(fallbackServers);
            await dns.promises.resolveSrv(srvName);
            console.warn(`System DNS could not resolve Atlas SRV (${systemDnsError.code || "DNS error"}); using configured MongoDB DNS fallback resolvers.`);
        } catch (fallbackError) {
            throw new Error(`MongoDB Atlas SRV lookup failed with system DNS (${systemDnsError.code || "DNS error"}) and fallback DNS (${fallbackError.code || "DNS error"}). Check the network, firewall, VPN, and MONGODB_DNS_SERVERS setting.`);
        }
    }
};

const provisionAdmin = async () => {
    const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.warn("Admin account not provisioned. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in backend/.env.");
        return;
    }

    const email = ADMIN_EMAIL.trim().toLowerCase();
    const existing = await User.findOne({ email }).select("role").lean();
    if (existing) {
        if (existing.role !== "admin") {
            throw new Error(`Configured ADMIN_EMAIL (${email}) belongs to a non-admin account; refusing to change its role automatically`);
        }
        console.log(`Bootstrap admin account found: ${email}; saved password was not changed`);
        return;
    }

    if (ADMIN_PASSWORD.length < 12) {
        throw new Error("ADMIN_PASSWORD must contain at least 12 characters when creating the bootstrap admin");
    }

    const password = await bcrypt.hash(ADMIN_PASSWORD, 12);
    await User.create({ name: ADMIN_NAME.trim(), email, password, role: "admin" });
    console.log(`Bootstrap admin account created: ${email}`);
};

const connectDB = async () => {
    await resolveAtlasSrv(process.env.MONGO_URI);
    const conn = await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log(`MongoDB connected: ${conn.connection.host}`);
    await provisionAdmin();
    return conn;
};

module.exports = connectDB;
module.exports.resolveAtlasSrv = resolveAtlasSrv;
