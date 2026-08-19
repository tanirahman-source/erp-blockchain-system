const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const User = sequelize.define("User", {
    username: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },

    email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true
    },

    passwordHash: {
        type: DataTypes.STRING,
        allowNull: false
    },

    role: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "USER"
    },

    organization: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: "Org1"
    },

    status: {
        type: DataTypes.STRING,
        defaultValue: "ACTIVE"
    }
});

module.exports = User;
