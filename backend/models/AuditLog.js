const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");


const AuditLog = sequelize.define("AuditLog", {

    transactionId:{
        type: DataTypes.STRING,
        allowNull:false
    },

    event:{
        type: DataTypes.STRING,
        allowNull:false
    },

    status:{
        type: DataTypes.STRING,
        allowNull:false
    },

    description:{
        type: DataTypes.TEXT
    }

});


module.exports = AuditLog;
