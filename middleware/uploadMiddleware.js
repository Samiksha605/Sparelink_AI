const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");
const { getEnvConfig } = require("../config/env");

const UPLOADS_ROOT = path.resolve(__dirname, "..", "uploads");
const ALLOWED_SUBDIRS = new Set(["parts", "ai", "general"]);

const ALLOWED_IMAGE_TYPES = Object.freeze({
    "image/jpeg": [".jpg", ".jpeg"],
    "image/png": [".png"],
    "image/webp": [".webp"]
});

const ensureDirectory = (dirPath) => {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
};

const hasValidImageSignature = (buffer, mimeType) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
        return false;
    }

    if (mimeType === "image/jpeg") {
        return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }

    if (mimeType === "image/png") {
        return (
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0d &&
            buffer[5] === 0x0a &&
            buffer[6] === 0x1a &&
            buffer[7] === 0x0a
        );
    }

    if (mimeType === "image/webp") {
        return (
            buffer.toString("ascii", 0, 4) === "RIFF" &&
            buffer.toString("ascii", 8, 12) === "WEBP"
        );
    }

    return false;
};

const removeFileQuietly = (filePath) => {
    if (!filePath) {
        return;
    }
    try {
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    } catch {
        // Ignore cleanup errors
    }
};

const imageFileFilter = (req, file, cb) => {
    const allowedExtensions = ALLOWED_IMAGE_TYPES[file.mimetype];
    const ext = path.extname(file.originalname || "").toLowerCase();

    if (!allowedExtensions || !allowedExtensions.includes(ext)) {
        const error = new Error("Only JPEG, PNG, and WebP images are allowed");
        error.statusCode = 400;
        return cb(error, false);
    }

    return cb(null, true);
};

const verifyUploadedImage = (req, res, next) => {
    if (!req.file) {
        return next();
    }

    try {
        let header;
        if (req.file.buffer) {
            header = req.file.buffer.subarray(0, 12);
        } else if (req.file.path) {
            const fd = fs.openSync(req.file.path, "r");
            try {
                header = Buffer.alloc(12);
                fs.readSync(fd, header, 0, 12, 0);
            } finally {
                fs.closeSync(fd);
            }
        }

        if (!hasValidImageSignature(header, req.file.mimetype)) {
            removeFileQuietly(req.file.path);
            const error = new Error("Uploaded file content does not match a valid image");
            error.statusCode = 400;
            return next(error);
        }

        return next();
    } catch {
        removeFileQuietly(req.file.path);
        const error = new Error("Failed to verify uploaded image");
        error.statusCode = 400;
        return next(error);
    }
};

const createImageUpload = ({
    fieldName = "image",
    subdir = "general",
    maxSizeMb,
    storageMode = "disk"
} = {}) => {
    const limitMb = maxSizeMb || getEnvConfig().maxUploadMb;

    let storage;
    if (storageMode === "memory") {
        storage = multer.memoryStorage();
    } else {
        const safeSubdir = ALLOWED_SUBDIRS.has(subdir) ? subdir : "general";
        const targetDir = path.join(UPLOADS_ROOT, safeSubdir);

        storage = multer.diskStorage({
            destination: (req, file, cb) => {
                ensureDirectory(targetDir);
                cb(null, targetDir);
            },
            filename: (req, file, cb) => {
                const allowedExts = ALLOWED_IMAGE_TYPES[file.mimetype] || [];
                const originalExt = path.extname(file.originalname || "").toLowerCase();
                const safeExt = allowedExts.includes(originalExt) ? originalExt : allowedExts[0];
                cb(null, `${crypto.randomUUID()}${safeExt}`);
            }
        });
    }

    const upload = multer({
        storage,
        fileFilter: imageFileFilter,
        limits: {
            fileSize: limitMb * 1024 * 1024,
            files: 1
        }
    });

    return [upload.single(fieldName), verifyUploadedImage];
};

const ALLOWED_BULK_EXTENSIONS = new Set([".csv", ".xlsx"]);
const ALLOWED_BULK_MIMES = new Set([
    "text/csv",
    "application/csv",
    "text/plain",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/octet-stream"
]);

const bulkFileFilter = (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!ALLOWED_BULK_EXTENSIONS.has(ext) || !ALLOWED_BULK_MIMES.has(file.mimetype)) {
        const error = new Error("Only CSV (.csv) and Excel (.xlsx) files are allowed");
        error.statusCode = 400;
        return cb(error, false);
    }
    return cb(null, true);
};

const uploadBulkFile = multer({
    storage: multer.memoryStorage(),
    fileFilter: bulkFileFilter,
    limits: {
        fileSize: (getEnvConfig().maxUploadMb || 5) * 1024 * 1024,
        files: 1
    }
}).single("file");

const uploadPartImage = createImageUpload({
    fieldName: "image",
    subdir: "parts",
    storageMode: "disk"
});

const uploadMemoryImage = createImageUpload({
    fieldName: "image",
    storageMode: "memory"
});

module.exports = {
    ALLOWED_IMAGE_TYPES,
    UPLOADS_ROOT,
    createImageUpload,
    uploadPartImage,
    uploadMemoryImage,
    uploadBulkFile,
    hasValidImageSignature,
    verifyUploadedImage
};
