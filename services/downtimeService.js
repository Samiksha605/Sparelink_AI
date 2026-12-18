const round2 = (n) => Math.round(n * 100) / 100;

const calculateDowntimeCost = ({
    downtimeHours,
    hourlyProductionLoss,
    idleLaborCostPerHour = 0,
    slaPenaltyPerHour = 0,
    estimatedScrapCost = 0,
    standardLeadTimeHours = null,
    spareLinkLeadTimeHours = null,
    emergencyPremiumCost = 0
}) => {
    const hourlyBurnRate = hourlyProductionLoss + idleLaborCostPerHour + slaPenaltyPerHour;
    const productionLoss = downtimeHours * hourlyProductionLoss;
    const laborCost = downtimeHours * idleLaborCostPerHour;
    const penaltyCost = downtimeHours * slaPenaltyPerHour;
    const totalDowntimeCost = productionLoss + laborCost + penaltyCost + estimatedScrapCost;

    const result = {
        inputs: {
            downtimeHours: round2(downtimeHours),
            hourlyProductionLoss: round2(hourlyProductionLoss),
            idleLaborCostPerHour: round2(idleLaborCostPerHour),
            slaPenaltyPerHour: round2(slaPenaltyPerHour),
            estimatedScrapCost: round2(estimatedScrapCost),
            standardLeadTimeHours: standardLeadTimeHours !== null ? round2(standardLeadTimeHours) : null,
            spareLinkLeadTimeHours: spareLinkLeadTimeHours !== null ? round2(spareLinkLeadTimeHours) : null,
            emergencyPremiumCost: round2(emergencyPremiumCost)
        },
        breakdown: {
            hourlyBurnRate: round2(hourlyBurnRate),
            productionLoss: round2(productionLoss),
            laborCost: round2(laborCost),
            penaltyCost: round2(penaltyCost),
            scrapCost: round2(estimatedScrapCost),
            totalDowntimeCost: round2(totalDowntimeCost)
        },
        comparison: null,
        formulas: {
            hourlyBurnRate: "hourlyProductionLoss + idleLaborCostPerHour + slaPenaltyPerHour",
            productionLoss: "downtimeHours * hourlyProductionLoss",
            laborCost: "downtimeHours * idleLaborCostPerHour",
            penaltyCost: "downtimeHours * slaPenaltyPerHour",
            totalDowntimeCost: "productionLoss + laborCost + penaltyCost + estimatedScrapCost",
            grossSavings: "max(0, standardLeadTimeHours - spareLinkLeadTimeHours) * hourlyBurnRate",
            netSavings: "grossSavings - emergencyPremiumCost"
        }
    };

    if (standardLeadTimeHours !== null && spareLinkLeadTimeHours !== null) {
        const standardCost = standardLeadTimeHours * hourlyBurnRate + estimatedScrapCost;
        const spareLinkCost = spareLinkLeadTimeHours * hourlyBurnRate + estimatedScrapCost + emergencyPremiumCost;
        const hoursSaved = Math.max(0, standardLeadTimeHours - spareLinkLeadTimeHours);
        const grossSavings = hoursSaved * hourlyBurnRate;
        const netSavings = grossSavings - emergencyPremiumCost;

        result.comparison = {
            standardProcurementCost: round2(standardCost),
            spareLinkEmergencyCost: round2(spareLinkCost),
            hoursSaved: round2(hoursSaved),
            grossSavings: round2(grossSavings),
            emergencyPremiumCost: round2(emergencyPremiumCost),
            netSavings: round2(netSavings)
        };
    }

    return result;
};

module.exports = {
    calculateDowntimeCost
};
