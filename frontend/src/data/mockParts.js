const mockParts = [
  {
    id: 1,
    name: "Inductive Proximity Sensor",
    brand: "Omron",
    partNumber: "E2E-X5ME1",
    category: "sensors",
    price: 850,
    quantity: 12,
    seller: "Demo Industrial Supplier A",
    location: "Hingna MIDC, Nagpur",
    distance: 2.4,
    image: "/images/proximity-sensor.jpg",
    specifications: {
      type: "Inductive",
      voltage: "10–30 V DC",
      sensingDistance: "5 mm"
    }
  },
  {
    id: 2,
    name: "Deep Groove Ball Bearing",
    brand: "SKF",
    partNumber: "6205-2RS1",
    category: "bearings",
    price: 420,
    quantity: 25,
    seller: "Demo Industrial Supplier B",
    location: "Hingna MIDC, Nagpur",
    distance: 3.1,
    image: "/images/ball-bearing.jpg",
    specifications: {
      innerDiameter: "25 mm",
      outerDiameter: "52 mm",
      width: "15 mm"
    }
  },
  {
    id: 3,
    name: "Industrial Contactor",
    brand: "Demo Brand",
    partNumber: "CT-09",
    category: "electrical",
    price: 1250,
    quantity: 8,
    seller: "Demo Electrical Supplier",
    location: "Butibori MIDC, Nagpur",
    distance: 12.5,
    image: "/images/contactor.jpg",
    specifications: {
      current: "9 A",
      poles: "3"
    }
  },
  {
    id: 4,
    name: "Pneumatic Solenoid Valve",
    brand: "Demo Brand",
    partNumber: "SV-210",
    category: "pneumatics",
    price: 1450,
    quantity: 6,
    seller: "Demo Automation Supplier",
    location: "Hingna MIDC, Nagpur",
    distance: 4.2,
    image: "/images/solenoid-valve.jpg",
    specifications: {
      voltage: "24 V DC",
      configuration: "5/2"
    }
  },
  {
    id: 5,
    name: "Industrial Timing Belt",
    brand: "Demo Brand",
    partNumber: "HTD-450-5M",
    category: "belts",
    price: 680,
    quantity: 18,
    seller: "Demo Mechanical Supplier",
    location: "Nagpur",
    distance: 5.6,
    image: "/images/timing-belt.jpg",
    specifications: {
      pitch: "5 mm",
      length: "450 mm"
    }
  },
  {
    id: 6,
    name: "Industrial Oil Seal",
    brand: "Demo Brand",
    partNumber: "OS-35-52-7",
    category: "seals",
    price: 180,
    quantity: 40,
    seller: "Demo Industrial Supplier C",
    location: "Nagpur",
    distance: 6.2,
    image: "/images/oil-seal.jpg",
    specifications: {
      innerDiameter: "35 mm",
      outerDiameter: "52 mm",
      width: "7 mm"
    }
  }
  ,
  {
    id: 7,
    name: "Inductive Proximity Sensor",
    brand: "Demo Sensor A",
    partNumber: "IPS-M12-NO-05",
    category: "sensors",
    price: 920,
    quantity: 15,
    seller: "Demo Automation Supplier",
    location: "Hingna MIDC, Nagpur",
    distance: 3.2,
    image: "/images/proximity-sensor.jpg",
    specifications: {
      type: "Inductive",
      voltage: "12-24 V DC",
      outputType: "NPN",
      diameter: "M12",
      sensingDistance: "5 mm",
      switching: "NO",
      mounting: "Non-flush",
      connection: "3-wire cable",
      ipRating: "IP67",
      switchingFrequency: "500 Hz"
    }
  },
  {
    id: 8,
    name: "Inductive Proximity Sensor",
    brand: "Demo Sensor B",
    partNumber: "IPS-M12-PNP-05",
    category: "sensors",
    price: 780,
    quantity: 20,
    seller: "Demo Industrial Supplier B",
    location: "Hingna MIDC, Nagpur",
    distance: 1.8,
    image: "/images/proximity-sensor.jpg",
    specifications: {
      type: "Inductive",
      voltage: "12-24 V DC",
      outputType: "PNP",
      diameter: "M12",
      sensingDistance: "5 mm",
      switching: "NO",
      mounting: "Non-flush",
      connection: "3-wire cable",
      ipRating: "IP67",
      switchingFrequency: "500 Hz"
    }
  },
  {
    id: 9,
    name: "Inductive Proximity Sensor",
    brand: "Demo Sensor C",
    partNumber: "IPS-M12-NPN-05",
    category: "sensors",
    price: 1050,
    quantity: 8,
    seller: "Demo Industrial Supplier C",
    location: "MIHAN, Nagpur",
    distance: 7.5,
    image: "/images/proximity-sensor.jpg",
    specifications: {
      type: "Inductive",
      voltage: "12-24 V DC",
      outputType: "NPN",
      diameter: "M12",
      sensingDistance: "5 mm",
      switching: "NO",
      mounting: "Non-flush",
      connection: "3-wire cable",
      ipRating: "IP67",
      switchingFrequency: "500 Hz"
    }
  },
  {
    id: 10,
    name: "Inductive Proximity Sensor",
    brand: "Demo Sensor D",
    partNumber: "IPS-M12-04",
    category: "sensors",
    price: 650,
    quantity: 10,
    seller: "Demo Mechanical Supplier",
    location: "Hingna MIDC, Nagpur",
    distance: 2.1,
    image: "/images/proximity-sensor.jpg",
    specifications: {
      type: "Inductive",
      voltage: "12-24 V DC",
      diameter: "M12",
      sensingDistance: "5 mm",
      switching: "NO"
    }
  }
];

export default mockParts;