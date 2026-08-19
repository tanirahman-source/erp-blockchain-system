const crypto = require("crypto");

function generateHash(data) {

    const jsonData = JSON.stringify(data);

    return crypto
        .createHash("sha256")
        .update(jsonData)
        .digest("hex");

}

module.exports = generateHash;
