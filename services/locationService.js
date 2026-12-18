const {
    normalizeIndustrialArea,
    getAreaHubCoordinates
} = require("../config/constants");

const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

const isValidCoordinatePair = (coords) =>
    Array.isArray(coords) &&
    coords.length === 2 &&
    Number.isFinite(coords[0]) &&
    Number.isFinite(coords[1]) &&
    coords[0] >= -180 &&
    coords[0] <= 180 &&
    coords[1] >= -90 &&
    coords[1] <= 90;

const parseCoordinatesInput = (input) => {
    if (input === undefined || input === null) {
        return null;
    }

    if (Array.isArray(input) && input.length === 2) {
        const lon = Number(input[0]);
        const lat = Number(input[1]);
        const pair = [lon, lat];
        return isValidCoordinatePair(pair) ? pair : false;
    }

    if (typeof input === "object") {
        if (Array.isArray(input.coordinates)) {
            return parseCoordinatesInput(input.coordinates);
        }

        const rawLon = input.lng ?? input.lon ?? input.longitude;
        const rawLat = input.lat ?? input.latitude;
        if (rawLon !== undefined && rawLat !== undefined) {
            const lon = Number(rawLon);
            const lat = Number(rawLat);
            const pair = [lon, lat];
            return isValidCoordinatePair(pair) ? pair : false;
        }
    }

    return false;
};

const buildGeoPoint = (coords) => {
    if (!isValidCoordinatePair(coords)) {
        return undefined;
    }
    return {
        type: "Point",
        coordinates: [coords[0], coords[1]]
    };
};

const calculateDistanceKm = (fromCoords, toCoords) => {
    if (!isValidCoordinatePair(fromCoords) || !isValidCoordinatePair(toCoords)) {
        return null;
    }

    const [lon1, lat1] = fromCoords;
    const [lon2, lat2] = toCoords;

    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) *
            Math.cos(toRadians(lat2)) *
            Math.sin(dLon / 2) *
            Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(EARTH_RADIUS_KM * c * 100) / 100;
};

const resolveAreaAndLocation = (rawArea, rawLocationInput) => {
    const industrialArea = normalizeIndustrialArea(rawArea);
    if (!industrialArea) {
        return { error: "industrialArea must be one of: Hingna MIDC, Butibori MIDC, MIHAN, Kalmeshwar MIDC" };
    }

    if (rawLocationInput !== undefined && rawLocationInput !== null) {
        const parsedCoords = parseCoordinatesInput(rawLocationInput);
        if (parsedCoords === false) {
            return { error: "location coordinates must be valid [longitude, latitude] numbers" };
        }
        if (parsedCoords) {
            return {
                industrialArea,
                location: buildGeoPoint(parsedCoords),
                coordinatesSource: "exact"
            };
        }
    }

    const hubCoords = getAreaHubCoordinates(industrialArea);
    return {
        industrialArea,
        location: buildGeoPoint(hubCoords),
        coordinatesSource: "midc_hub_reference"
    };
};

module.exports = {
    isValidCoordinatePair,
    parseCoordinatesInput,
    buildGeoPoint,
    calculateDistanceKm,
    resolveAreaAndLocation
};
