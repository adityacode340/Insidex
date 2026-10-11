const dns = require("dns");

dns.setServers(["8.8.8.8", "1.1.1.1"]);

require("dotenv").config();
const mongoose = require("mongoose");

console.log("URI loaded:", !!process.env.MONGO_URI);

mongoose.connect(process.env.MONGO_URI)
    .then(() => {
        console.log("MongoDB connection SUCCESS");
        process.exit(0);
    })
    .catch((error) => {
        console.error("MongoDB connection FAILED");
        console.error(error);
        process.exit(1);
    });