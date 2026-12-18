const { SENSOR_SPEC_KEYS } = require("../config/constants");

const PARAMETER_LABELS = Object.freeze({
    sensorType: "Sensor Type",
    voltageRange: "Voltage Range",
    outputType: "Output Type",
    mountingDiameter: "Mounting Diameter",
    sensingDistance: "Sensing Distance",
    switchingMode: "Switching Mode",
    mountingStyle: "Mounting Style",
    connectionType: "Connection Type",
    ipRating: "IP Rating",
    switchingFrequency: "Switching Frequency"
});

const cleanString = (val) => {
    if (val === undefined || val === null) {
        return null;
    }
    const str = String(val).trim();
    return str.length > 0 ? str : null;
};

const parseVoltageRange = (val) => {
    const str = cleanString(val);
    if (!str) return null;

    const normalized = str.toUpperCase().replace(/\s+/g, " ");
    const currentType = normalized.includes("AC/DC") || normalized.includes("UC")
        ? "AC/DC"
        : normalized.includes("AC")
            ? "AC"
            : normalized.includes("DC")
                ? "DC"
                : null;

    const rangeMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:-|TO|–|~)\s*(\d+(?:\.\d+)?)/);
    if (rangeMatch) {
        const min = Number(rangeMatch[1]);
        const max = Number(rangeMatch[2]);
        return {
            min: Math.min(min, max),
            max: Math.max(min, max),
            currentType,
            raw: str
        };
    }

    const singleMatch = normalized.match(/(\d+(?:\.\d+)?)/);
    if (singleMatch) {
        const v = Number(singleMatch[1]);
        return { min: v, max: v, currentType, raw: str };
    }

    return { min: null, max: null, currentType, raw: str };
};

const parseDiameterMm = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const m = str.toUpperCase().match(/M?\s*(\d+(?:\.\d+)?)\s*(?:MM)?/);
    return m ? Number(m[1]) : null;
};

const parseDistanceMm = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const m = str.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(mm|cm|m)?/);
    if (!m) return null;
    const num = Number(m[1]);
    const unit = m[2] || "mm";
    if (unit === "cm") return num * 10;
    if (unit === "m") return num * 1000;
    return num;
};

const parseOutputType = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const u = str.toUpperCase();
    const hasNpn = u.includes("NPN");
    const hasPnp = u.includes("PNP");
    if ((hasNpn && hasPnp) || u.includes("PUSH-PULL") || u.includes("PUSHPULL")) {
        return "DUAL";
    }
    if (hasNpn) return "NPN";
    if (hasPnp) return "PNP";
    return u;
};

const parseSwitchingMode = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const u = str.toUpperCase().replace(/\s+/g, "");
    if (
        (u.includes("NO") && u.includes("NC")) ||
        u.includes("CHANGEOVER") ||
        u.includes("PROGRAMMABLE") ||
        u.includes("SELECTABLE")
    ) {
        return "NO/NC";
    }
    if (u === "NO" || u.includes("NORMALLYOPEN")) return "NO";
    if (u === "NC" || u.includes("NORMALLYCLOSED")) return "NC";
    return u;
};

const parseMountingStyle = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const u = str.toUpperCase();
    if (u.includes("NON-FLUSH") || u.includes("NONFLUSH") || u.includes("UNSHIELDED")) {
        return "NON-FLUSH";
    }
    if (u.includes("FLUSH") || u.includes("SHIELDED") || u.includes("EMBEDDABLE")) {
        return "FLUSH";
    }
    return u;
};

const parseConnectionType = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const u = str.toUpperCase();
    if (u.includes("M12")) return "M12 CONNECTOR";
    if (u.includes("M8")) return "M8 CONNECTOR";
    if (u.includes("CABLE") || u.includes("WIRE") || u.includes("PRE-WIRED")) return "CABLE";
    if (u.includes("TERMINAL")) return "TERMINAL";
    return u;
};

const parseIpRating = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const m = str.toUpperCase().match(/IP\s*(\d)(\d)/);
    if (!m) return null;
    return {
        dust: Number(m[1]),
        water: Number(m[2]),
        raw: `IP${m[1]}${m[2]}`
    };
};

const parseFrequencyHz = (val) => {
    const str = cleanString(val);
    if (!str) return null;
    const m = str.toLowerCase().match(/(\d+(?:\.\d+)?)\s*(khz|hz)?/);
    if (!m) return null;
    const num = Number(m[1]);
    return m[2] === "khz" ? num * 1000 : num;
};

const extractSpecs = (input = {}) => {
    const src = input && typeof input === "object" ? input : {};
    const out = {};
    for (const key of SENSOR_SPEC_KEYS) {
        const val = cleanString(src[key]);
        if (val !== null) {
            out[key] = val;
        }
    }
    return out;
};

const compareParameter = (key, reqVal, candVal) => {
    switch (key) {
        case "sensorType": {
            const r = reqVal.toLowerCase();
            const c = candVal.toLowerCase();
            if (r === c || c.includes(r) || r.includes(c)) {
                return { status: "match", reason: `Both are ${candVal}` };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Sensor type differs (required: ${reqVal}, candidate: ${candVal})`
            };
        }

        case "voltageRange": {
            const r = parseVoltageRange(reqVal);
            const c = parseVoltageRange(candVal);
            if (!r || !c || r.min === null || c.min === null) {
                return r?.raw.toLowerCase() === c?.raw.toLowerCase()
                    ? { status: "match", reason: `Voltage matches (${candVal})` }
                    : { status: "verify", reason: `Could not strictly parse voltage ranges (${reqVal} vs ${candVal})` };
            }

            if (r.currentType && c.currentType && r.currentType !== "AC/DC" && c.currentType !== "AC/DC" && r.currentType !== c.currentType) {
                return {
                    status: "mismatch",
                    severity: "hard",
                    reason: `Supply type mismatch (required ${r.currentType}, candidate ${c.currentType})`
                };
            }

            if (c.min <= r.min && c.max >= r.max) {
                return { status: "match", reason: `Candidate ${candVal} covers required ${reqVal}` };
            }

            const overlaps = Math.max(r.min, c.min) <= Math.min(r.max, c.max);
            if (overlaps) {
                return {
                    status: "verify",
                    reason: `Partial voltage overlap (required ${reqVal}, candidate ${candVal}); verify actual supply voltage`
                };
            }

            return {
                status: "mismatch",
                severity: "hard",
                reason: `Voltage range incompatible (required ${reqVal}, candidate ${candVal})`
            };
        }

        case "outputType": {
            const r = parseOutputType(reqVal);
            const c = parseOutputType(candVal);
            if (r === c) {
                return { status: "match", reason: `Output type matches (${c})` };
            }
            if (c === "DUAL") {
                return { status: "verify", reason: `Candidate supports dual/configurable output (${candVal}); verify wiring for ${r}` };
            }
            if (r === "DUAL") {
                return { status: "verify", reason: `Required spec allows dual output; candidate is ${candVal}` };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Output type mismatch (required ${r}, candidate ${c})`
            };
        }

        case "mountingDiameter": {
            const r = parseDiameterMm(reqVal);
            const c = parseDiameterMm(candVal);
            if (r === null || c === null) {
                return reqVal.toLowerCase() === candVal.toLowerCase()
                    ? { status: "match", reason: `Mounting diameter matches (${candVal})` }
                    : { status: "verify", reason: `Verify mounting diameter (${reqVal} vs ${candVal})` };
            }
            if (r === c) {
                return { status: "match", reason: `Mounting diameter matches (M${c})` };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Mounting diameter mismatch (required M${r}, candidate M${c})`
            };
        }

        case "sensingDistance": {
            const r = parseDistanceMm(reqVal);
            const c = parseDistanceMm(candVal);
            if (r === null || c === null) {
                return reqVal.toLowerCase() === candVal.toLowerCase()
                    ? { status: "match", reason: `Sensing distance matches (${candVal})` }
                    : { status: "verify", reason: `Verify sensing distance (${reqVal} vs ${candVal})` };
            }
            if (c === r) {
                return { status: "match", reason: `Exact sensing distance (${c} mm)` };
            }
            if (c > r) {
                return {
                    status: "verify",
                    reason: `Candidate has longer sensing distance (${c} mm vs required ${r} mm); verify target clearance`
                };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Sensing distance too short (required ${r} mm, candidate ${c} mm)`
            };
        }

        case "switchingMode": {
            const r = parseSwitchingMode(reqVal);
            const c = parseSwitchingMode(candVal);
            if (r === c) {
                return { status: "match", reason: `Switching mode matches (${c})` };
            }
            if (c === "NO/NC") {
                return { status: "verify", reason: `Candidate supports NO/NC (${candVal}); confirm configuration for ${r}` };
            }
            if (r === "NO/NC") {
                return { status: "verify", reason: `Required NO/NC; candidate provides ${c}` };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Switching mode mismatch (required ${r}, candidate ${c})`
            };
        }

        case "mountingStyle": {
            const r = parseMountingStyle(reqVal);
            const c = parseMountingStyle(candVal);
            if (r === c) {
                return { status: "match", reason: `Mounting style matches (${c})` };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Mounting style mismatch (required ${r}, candidate ${c})`
            };
        }

        case "connectionType": {
            const r = parseConnectionType(reqVal);
            const c = parseConnectionType(candVal);
            if (r === c) {
                return { status: "match", reason: `Connection type matches (${c})` };
            }
            return {
                status: "verify",
                reason: `Connection type differs (required ${r}, candidate ${c}); verify cable/adapter compatibility`
            };
        }

        case "ipRating": {
            const r = parseIpRating(reqVal);
            const c = parseIpRating(candVal);
            if (!r || !c) {
                return reqVal.toLowerCase() === candVal.toLowerCase()
                    ? { status: "match", reason: `IP rating matches (${candVal})` }
                    : { status: "verify", reason: `Verify IP rating (${reqVal} vs ${candVal})` };
            }
            if (c.dust >= r.dust && c.water >= r.water) {
                return {
                    status: "match",
                    reason: c.dust === r.dust && c.water === r.water
                        ? `IP rating matches (${c.raw})`
                        : `Candidate ${c.raw} meets or exceeds required ${r.raw}`
                };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `IP rating below requirement (required ${r.raw}, candidate ${c.raw})`
            };
        }

        case "switchingFrequency": {
            const r = parseFrequencyHz(reqVal);
            const c = parseFrequencyHz(candVal);
            if (r === null || c === null) {
                return reqVal.toLowerCase() === candVal.toLowerCase()
                    ? { status: "match", reason: `Switching frequency matches (${candVal})` }
                    : { status: "verify", reason: `Verify switching frequency (${reqVal} vs ${candVal})` };
            }
            if (c >= r) {
                return {
                    status: "match",
                    reason: c === r
                        ? `Switching frequency matches (${c} Hz)`
                        : `Candidate frequency (${c} Hz) meets or exceeds required (${r} Hz)`
                };
            }
            return {
                status: "mismatch",
                severity: "hard",
                reason: `Switching frequency too low (required ${r} Hz, candidate ${c} Hz)`
            };
        }

        default:
            return reqVal.toLowerCase() === candVal.toLowerCase()
                ? { status: "match", reason: "Exact match" }
                : { status: "verify", reason: "Manual verification advised" };
    }
};

const evaluateSensorCompatibility = (requiredInput, candidateInput) => {
    const required = extractSpecs(requiredInput);
    const candidate = extractSpecs(candidateInput);

    const matched = [];
    const mismatched = [];
    const verificationNeeded = [];
    const missing = [];

    for (const key of SENSOR_SPEC_KEYS) {
        const label = PARAMETER_LABELS[key];
        const reqVal = required[key] ?? null;
        const candVal = candidate[key] ?? null;

        if (!reqVal && !candVal) {
            missing.push({
                parameter: key,
                label,
                side: "both",
                required: null,
                candidate: null,
                reason: `${label} not provided on either required or candidate spec`
            });
            continue;
        }

        if (reqVal && !candVal) {
            missing.push({
                parameter: key,
                label,
                side: "candidate",
                required: reqVal,
                candidate: null,
                reason: `Candidate is missing ${label} (required: ${reqVal})`
            });
            continue;
        }

        if (!reqVal && candVal) {
            missing.push({
                parameter: key,
                label,
                side: "required",
                required: null,
                candidate: candVal,
                reason: `Required specification omitted ${label} (candidate: ${candVal})`
            });
            continue;
        }

        const result = compareParameter(key, reqVal, candVal);
        if (result.status === "match") {
            matched.push({ parameter: key, label, required: reqVal, candidate: candVal, reason: result.reason });
        } else if (result.status === "verify") {
            verificationNeeded.push({ parameter: key, label, required: reqVal, candidate: candVal, reason: result.reason });
        } else {
            mismatched.push({
                parameter: key,
                label,
                required: reqVal,
                candidate: candVal,
                severity: result.severity || "hard",
                reason: result.reason
            });
        }
    }

    const totalRequired = SENSOR_SPEC_KEYS.filter((k) => Boolean(required[k])).length;
    const missingCandidateCount = missing.filter((m) => m.side === "candidate").length;
    const hasHardMismatch = mismatched.some((m) => m.severity === "hard");

    let verdict;
    if (hasHardMismatch) {
        verdict = "Incompatible";
    } else if (totalRequired === 0 || missingCandidateCount > 0 || verificationNeeded.length > 0) {
        verdict = "Verification Required";
    } else {
        verdict = "Potential Match";
    }

    const denominator = Math.max(totalRequired, 1);
    const weightedMatch = matched.length + verificationNeeded.length * 0.6;
    const score = totalRequired === 0
        ? 0
        : Math.max(
            0,
            Math.min(100, Math.round((weightedMatch / denominator) * 100 - mismatched.length * 20))
        );

    return {
        verdict,
        score,
        parametersEvaluated: SENSOR_SPEC_KEYS.length,
        requiredParametersProvided: totalRequired,
        matched,
        mismatched,
        verificationNeeded,
        missing,
        summary: {
            matchedCount: matched.length,
            mismatchedCount: mismatched.length,
            verificationCount: verificationNeeded.length,
            missingCount: missing.length
        }
    };
};

module.exports = {
    PARAMETER_LABELS,
    extractSpecs,
    evaluateSensorCompatibility
};
