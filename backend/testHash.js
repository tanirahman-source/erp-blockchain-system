const generateHash = require("./hash");

const transaction = {
    transactionId: "TX002",
    supplier: "ABC Ltd",
    amount: 50000,
    status: "APPROVED"
};

const hash = generateHash(transaction);

console.log("Transaction:");
console.log(transaction);

console.log("SHA-256 Hash:");
console.log(hash);
