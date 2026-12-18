const Notification = require("../models/Notification");

let ioInstance = null;

const setIO = (io) => {
    ioInstance = io;
};

const getIO = () => ioInstance;

const emitToUser = (userId, event, payload) => {
    if (!ioInstance || !userId) {
        return;
    }
    ioInstance.to(`user:${userId.toString()}`).emit(event, payload);
};

const emitToRoom = (room, event, payload) => {
    if (!ioInstance || !room) {
        return;
    }
    ioInstance.to(room).emit(event, payload);
};

const createAndEmitNotification = async ({
    recipientId,
    type,
    title,
    message,
    data = {}
}) => {
    if (!recipientId) {
        return null;
    }

    const notification = await Notification.create({
        recipientId,
        type,
        title,
        message,
        data
    });

    emitToUser(recipientId, "notification:new", notification);
    return notification;
};

const notifyMultipleUsers = async (recipientIds, { type, title, message, data = {} }) => {
    const uniqueIds = [...new Set((recipientIds || []).filter(Boolean).map((id) => id.toString()))];
    if (uniqueIds.length === 0) {
        return [];
    }

    const docs = uniqueIds.map((recipientId) => ({
        recipientId,
        type,
        title,
        message,
        data
    }));

    const created = await Notification.insertMany(docs);

    for (const notification of created) {
        emitToUser(notification.recipientId, "notification:new", notification);
    }

    return created;
};

module.exports = {
    setIO,
    getIO,
    emitToUser,
    emitToRoom,
    createAndEmitNotification,
    notifyMultipleUsers
};
