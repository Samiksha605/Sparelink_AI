const {inventoryTerm} = require("./partSamples");
const { SENSOR_SPEC_KEYS } = require("../config/constants");

/**
 * Integration adapter for Member 3's external AI/OCR service.
 * IMPORTANT: This service intentionally does NOT fabricate AI recognition results.
 * When AI_SERVICE_URL is not configured or unreachable, callers receive an explicit 503/502/504 error.
 */
const AI_CONTRACT = Object.freeze({
    envVars: ["AI_SERVICE_URL", "AI_API_KEY (optional)", "AI_IDENTIFY_PATH (optional, default /api/image-search)", "AI_TIMEOUT_MS (optional, default 15000)"],
    request: {
        method: "POST",
        contentType: "multipart/form-data",
        field: "image",
        acceptedMimeTypes: ["image/jpeg", "image/png", "image/webp"]
    },
    expectedResponse: {
        partName: "string | null",
        brand: "string | null",
        partNumber: "string | null",
        category: "string | null",
        ocrText: "string",
        confidence: "number (0..1) | null",
        sensorSpecs: SENSOR_SPEC_KEYS
    }
});

const getAiConfig = () => {
    const baseUrl = (process.env.AI_SERVICE_URL || "").trim().replace(/\/+$/, "");
    const identifyPath = (process.env.AI_IDENTIFY_PATH || "/api/image-search").trim();
    const timeoutRaw = Number(process.env.AI_TIMEOUT_MS);
    const timeoutMs = Number.isInteger(timeoutRaw) && timeoutRaw >= 1000 ? timeoutRaw : 15000;
    const apiKey = (process.env.AI_API_KEY || "").trim();

    return {
        configured: baseUrl.length > 0,
        baseUrl,
        identifyPath: identifyPath.startsWith("/") ? identifyPath : `/${identifyPath}`,
        timeoutMs,
        hasApiKey: apiKey.length > 0,
        apiKey
    };
};

const getAiStatus = () => {
    const config = getAiConfig();
    return {
        configured: config.configured,
        status: config.configured ? "configured" : "not_configured",
        identifyPath: config.identifyPath,
        timeoutMs: config.timeoutMs,
        contract: AI_CONTRACT
    };
};

const identifyPartFromImage = async ({ buffer, mimeType, fileName }) => {
    const config = getAiConfig();

    if (!config.configured) {
        const error = new Error(
            "External AI/OCR service is not configured. Set AI_SERVICE_URL to Member 3's running AI endpoint."
        );
        error.statusCode = 503;
        throw error;
    }

    const formData = new FormData();
    const blob = new Blob([buffer], { type: mimeType });
    formData.append("image", blob, fileName || "part-image");

    const headers = {};
    if (config.hasApiKey) {
        headers.Authorization = `Bearer ${config.apiKey}`;
    }

    let response;
    try {
        response = await fetch(`${config.baseUrl}${config.identifyPath}`, {
            method: "POST",
            headers,
            body: formData,
            signal: AbortSignal.timeout(config.timeoutMs)
        });
    } catch (err) {
        if (err.name === "TimeoutError" || err.name === "AbortError") {
            const timeoutErr = new Error("External AI/OCR service timed out");
            timeoutErr.statusCode = 504;
            throw timeoutErr;
        }
        const unavailableErr = new Error("Unable to reach external AI/OCR service");
        unavailableErr.statusCode = 503;
        throw unavailableErr;
    }

    if (!response.ok) {
        const upstreamErr = new Error(`External AI/OCR service returned HTTP ${response.status}`);
        upstreamErr.statusCode = 502;
        throw upstreamErr;
    }

    let payload;
    try {
        payload = await response.json();
    } catch {
        const parseErr = new Error("External AI/OCR service returned invalid JSON");
        parseErr.statusCode = 502;
        throw parseErr;
    }

    if (typeof payload?.identifiedPart === "string") {
        // Member 3's /api/image-search reports confidence as a percentage.
        return {
            ...payload,
            inventoryTerm: inventoryTerm(payload.identifiedPart),
            confidence: Number.isFinite(payload.confidence) ? payload.confidence / 100 : null
        };
    }
    return payload;
};

module.exports = {
    AI_CONTRACT,
    getAiConfig,
    getAiStatus,
    identifyPartFromImage
};
