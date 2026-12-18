const { parse } = require("csv-parse/sync");
const ExcelJS = require("exceljs");
const {
    PART_CATEGORIES,
    PART_CONDITIONS,
    SENSOR_SPEC_KEYS,
    normalizeIndustrialArea
} = require("../config/constants");
const {
    isNonEmptyString,
    parseStrictNonNegativeNumber,
    parseStrictNonNegativeInteger,
    sanitizeImagePath
} = require("../utils/validation");

const TEMPLATE_COLUMNS = [
    "name",
    "brand",
    "partNumber",
    "category",
    "price",
    "quantity",
    "location",
    "industrialArea",
    "description",
    "unit",
    "condition",
    "lowStockThreshold",
    "image",
    ...SENSOR_SPEC_KEYS
];

const parseCsvBuffer = (buffer) => {
    const content = buffer.toString("utf8").replace(/^\uFEFF/, "");
    return parse(content, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
    });
};

const parseXlsxBuffer = async (buffer) => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);
    const worksheet = workbook.worksheets[0];

    if (!worksheet) {
        return [];
    }

    const headerRow = worksheet.getRow(1);
    const headers = [];
    headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        headers[colNumber] = String(cell.value ?? "").trim();
    });

    const rows = [];
    for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex += 1) {
        const row = worksheet.getRow(rowIndex);
        if (!row.hasValues) {
            continue;
        }

        const obj = {};
        let hasAnyContent = false;
        for (let col = 1; col < headers.length; col += 1) {
            const key = headers[col];
            if (!key) continue;

            const cellVal = row.getCell(col).value;
            let normalized = "";
            if (cellVal !== null && cellVal !== undefined) {
                if (typeof cellVal === "object" && "result" in cellVal) {
                    normalized = String(cellVal.result ?? "").trim();
                } else if (typeof cellVal === "object" && "text" in cellVal) {
                    normalized = String(cellVal.text ?? "").trim();
                } else {
                    normalized = String(cellVal).trim();
                }
            }

            if (normalized !== "") {
                hasAnyContent = true;
            }
            obj[key] = normalized;
        }

        if (hasAnyContent) {
            rows.push(obj);
        }
    }

    return rows;
};

const validateAndNormalizeRows = (rawRows, existingPartNumbersSet = new Set()) => {
    const seenInFile = new Set();
    const validRows = [];
    const invalidRows = [];
    const duplicateRows = [];
    const errors = [];

    rawRows.forEach((raw, index) => {
        const rowNumber = index + 2; // 1-based accounting for header row
        const rowErrors = [];

        const name = raw.name;
        const brand = raw.brand;
        const partNumber = raw.partNumber;
        const category = raw.category;
        const location = raw.location;

        if (!isNonEmptyString(name)) rowErrors.push({ row: rowNumber, field: "name", message: "name is required" });
        if (!isNonEmptyString(brand)) rowErrors.push({ row: rowNumber, field: "brand", message: "brand is required" });
        if (!isNonEmptyString(partNumber)) rowErrors.push({ row: rowNumber, field: "partNumber", message: "partNumber is required" });
        if (!isNonEmptyString(location)) rowErrors.push({ row: rowNumber, field: "location", message: "location is required" });

        if (!isNonEmptyString(category) || !PART_CATEGORIES.includes(category.trim())) {
            rowErrors.push({
                row: rowNumber,
                field: "category",
                message: `category must be one of: ${PART_CATEGORIES.join(", ")}`
            });
        }

        const price = parseStrictNonNegativeNumber(raw.price);
        if (price === null) {
            rowErrors.push({ row: rowNumber, field: "price", message: "price must be a non-negative number" });
        }

        const quantity = parseStrictNonNegativeInteger(raw.quantity);
        if (quantity === null) {
            rowErrors.push({ row: rowNumber, field: "quantity", message: "quantity must be a non-negative integer" });
        }

        let industrialArea;
        if (isNonEmptyString(raw.industrialArea)) {
            industrialArea = normalizeIndustrialArea(raw.industrialArea);
            if (!industrialArea) {
                rowErrors.push({
                    row: rowNumber,
                    field: "industrialArea",
                    message: "industrialArea must be Hingna MIDC, Butibori MIDC, MIHAN, or Kalmeshwar MIDC"
                });
            }
        } else if (isNonEmptyString(location)) {
            industrialArea = normalizeIndustrialArea(location) || undefined;
        }

        const condition = isNonEmptyString(raw.condition) ? raw.condition.trim() : "New";
        if (!PART_CONDITIONS.includes(condition)) {
            rowErrors.push({
                row: rowNumber,
                field: "condition",
                message: `condition must be one of: ${PART_CONDITIONS.join(", ")}`
            });
        }

        let lowStockThreshold = 5;
        if (raw.lowStockThreshold !== undefined && raw.lowStockThreshold !== "") {
            const parsedThreshold = parseStrictNonNegativeInteger(raw.lowStockThreshold);
            if (parsedThreshold === null) {
                rowErrors.push({
                    row: rowNumber,
                    field: "lowStockThreshold",
                    message: "lowStockThreshold must be a non-negative integer"
                });
            } else {
                lowStockThreshold = parsedThreshold;
            }
        }

        const imageCheck = sanitizeImagePath(raw.image);
        if (!imageCheck.valid) {
            rowErrors.push({ row: rowNumber, field: "image", message: "Invalid image URL or path" });
        }

        const trimmedPartNumber = isNonEmptyString(partNumber) ? partNumber.trim() : "";
        let isDuplicate = false;

        if (trimmedPartNumber) {
            const lowerPn = trimmedPartNumber.toLowerCase();
            if (seenInFile.has(lowerPn)) {
                isDuplicate = true;
                rowErrors.push({
                    row: rowNumber,
                    field: "partNumber",
                    message: `Duplicate partNumber "${trimmedPartNumber}" within uploaded file`
                });
            } else if (existingPartNumbersSet.has(lowerPn)) {
                isDuplicate = true;
                rowErrors.push({
                    row: rowNumber,
                    field: "partNumber",
                    message: `Part number "${trimmedPartNumber}" already exists in your inventory`
                });
            }
            seenInFile.add(lowerPn);
        }

        if (rowErrors.length > 0) {
            errors.push(...rowErrors);
            if (isDuplicate && rowErrors.length === 1) {
                duplicateRows.push({ row: rowNumber, partNumber: trimmedPartNumber, errors: rowErrors });
            } else {
                invalidRows.push({ row: rowNumber, partNumber: trimmedPartNumber, errors: rowErrors });
            }
            return;
        }

        const sensorSpecs = {};
        for (const key of SENSOR_SPEC_KEYS) {
            if (isNonEmptyString(raw[key])) {
                sensorSpecs[key] = raw[key].trim();
            }
        }

        validRows.push({
            row: rowNumber,
            data: {
                name: name.trim(),
                brand: brand.trim(),
                partNumber: trimmedPartNumber,
                category: category.trim(),
                price,
                quantity,
                location: location.trim(),
                industrialArea,
                description: isNonEmptyString(raw.description) ? raw.description.trim() : "",
                unit: isNonEmptyString(raw.unit) ? raw.unit.trim() : "pcs",
                condition,
                lowStockThreshold,
                image: imageCheck.value,
                sensorSpecs: Object.keys(sensorSpecs).length > 0 ? sensorSpecs : undefined
            }
        });
    });

    return {
        totalRows: rawRows.length,
        validRows,
        invalidRows,
        duplicateRows,
        errors
    };
};

const generateCsvTemplate = () => {
    const sample = [
        "Inductive Proximity Sensor M12",
        "Omron",
        "E2E-X5ME1",
        "Industrial Sensors",
        "1250",
        "10",
        "Hingna MIDC",
        "Hingna MIDC",
        "Shielded M12 inductive sensor",
        "pcs",
        "New",
        "3",
        "",
        "Inductive",
        "12-24V DC",
        "NPN",
        "M12",
        "5mm",
        "NO",
        "Flush",
        "Cable",
        "IP67",
        "1000 Hz"
    ];
    return `${TEMPLATE_COLUMNS.join(",")}\n${sample.join(",")}\n`;
};

const generateXlsxTemplate = async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("SpareParts");
    sheet.addRow(TEMPLATE_COLUMNS);
    sheet.addRow([
        "Inductive Proximity Sensor M12",
        "Omron",
        "E2E-X5ME1",
        "Industrial Sensors",
        1250,
        10,
        "Hingna MIDC",
        "Hingna MIDC",
        "Shielded M12 inductive sensor",
        "pcs",
        "New",
        3,
        "",
        "Inductive",
        "12-24V DC",
        "NPN",
        "M12",
        "5mm",
        "NO",
        "Flush",
        "Cable",
        "IP67",
        "1000 Hz"
    ]);
    return workbook.xlsx.writeBuffer();
};

module.exports = {
    TEMPLATE_COLUMNS,
    parseCsvBuffer,
    parseXlsxBuffer,
    validateAndNormalizeRows,
    generateCsvTemplate,
    generateXlsxTemplate
};
