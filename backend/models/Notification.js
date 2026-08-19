const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");

const Notification = sequelize.define("Notification", {

    userId: {
        type: DataTypes.INTEGER,
        allowNull: false
    },

    transactionId: {
        type: DataTypes.STRING,
        allowNull: true
    },

    type: {
        type: DataTypes.STRING,
        allowNull: false
    },

    title: {
        type: DataTypes.STRING,
        allowNull: false
    },

    message: {
        type: DataTypes.TEXT,
        allowNull: false
    },

    isRead: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    }

}, {
    indexes: [
        {
            fields: ["userId", "isRead"]
        },
        {
            fields: ["transactionId"]
        }
    ]
});

module.exports = Notification;
