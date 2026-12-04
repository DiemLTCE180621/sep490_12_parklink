const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const app = express();

// Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use("/uploads", express.static(path.join(__dirname, "../uploads")));


// Khai báo các API route của từng chức năng tại đây
const authRoutes = require("./routes/authRoutes");
const adminRoutes = require("./routes/adminRoutes");
const userRoutes = require("./routes/userRoutes");
const fieldInspectorRoutes = require("./routes/fieldInspectorRoutes");
const inspectorRoutes = require("./routes/inspectorRoutes");
const providerRoutes = require("./routes/providerRoutes");
const facilityRoutes = require("./routes/facilityRoutes");
const favoriteRoutes = require("./routes/favoriteRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/admin/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin/field-inspectors", fieldInspectorRoutes);
app.use("/api/inspector", inspectorRoutes);
app.use("/api/provider", providerRoutes);
app.use("/api/facilities", facilityRoutes);
app.use("/api/favorites", favoriteRoutes);
const reservationRoutes = require("./routes/reservationRoutes");
const confirmationRecordRoutes = require("./routes/confirmationRecordRoutes");
const webhookRoutes = require("./routes/webhookRoutes");

app.use("/api/reservations", reservationRoutes);
app.use("/api/confirmation-records", confirmationRecordRoutes);
app.use("/api/webhook", webhookRoutes);

const reviewRoutes = require("./routes/reviewRoutes");
app.use("/api/reviews", reviewRoutes);

const chatRoutes = require("./routes/chatRoutes");
app.use("/api/chats", chatRoutes);

const uploadRoutes = require("./routes/uploadRoutes");
app.use("/api/uploads", uploadRoutes);

const complaintRoutes = require("./routes/complaintRoutes");
app.use("/api/complaints", complaintRoutes);

const platformFeeRoutes = require("./routes/platformFeeRoutes");
app.use("/api/platform-fees", platformFeeRoutes);

const vehicleTypeRoutes = require("./routes/vehicleTypeRoutes");
app.use("/api/vehicle-types", vehicleTypeRoutes);

const amenityRoutes = require("./routes/amenityRoutes");
app.use("/api/amenities", amenityRoutes);

const notificationRoutes = require("./routes/notificationRoutes");
app.use("/api/notifications", notificationRoutes);

const policyRoutes = require("./routes/policyRoutes");
app.use("/api/policies", policyRoutes);

const timelineSettingRoutes = require("./routes/timelineSettingRoutes");
app.use("/api/timeline-settings", timelineSettingRoutes);

// Simple route
app.get("/", (req, res) => {
    res.json({ message: "Welcome to the ParkLink API!" });
});

// Global Error Handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(err.status || 500).json({
        status: "error",
        message: err.message || "Lỗi hệ thống máy chủ"
    });
});

// Start Server
const port = process.env.PORT || 5000;

const server = app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});

// Initialize Socket.io
const { initSocket } = require("./config/socket");
initSocket(server);

// Background Expiration Scanner
const reservationService = require("./services/reservationService");
setInterval(() => {
    reservationService.checkAndCancelAllExpired().catch((err) => {
        console.error("[Background Scanner Error]:", err.message);
    });
}, 15000);

// Handle unhandled Promise rejection
process.on("unhandledRejection", (err) => {
    console.error("Lỗi Hệ Thống:", err.message);
    server.close(() => process.exit(1));
});
