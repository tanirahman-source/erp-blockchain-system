const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const Organization = sequelize.define("Organization", {
    name: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },

    mspId: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },

    status: {
        type: DataTypes.STRING,
        defaultValue: "ACTIVE"
    }
});

module.exports = Organization;
