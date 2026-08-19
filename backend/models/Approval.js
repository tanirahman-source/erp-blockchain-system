const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");


const Approval = sequelize.define("Approval", {

    transactionId:{
        type: DataTypes.STRING,
        allowNull:false
    },

    role:{
        type: DataTypes.STRING,
        allowNull:false
    },

    status:{
        type: DataTypes.STRING,
        defaultValue:"PENDING"
    },

    approvedBy:{
        type: DataTypes.STRING
    },

    approvedAt:{
        type: DataTypes.DATE
    }

});


module.exports = Approval;
