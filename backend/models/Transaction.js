const { DataTypes } = require("sequelize");
const sequelize = require("../config/database");


const Transaction = sequelize.define("Transaction", {

    transactionId:{
        type: DataTypes.STRING,
        unique:true,
        allowNull:false
    },

    supplier:{
        type:DataTypes.STRING,
        allowNull:false
    },

    amount:{
        type:DataTypes.FLOAT,
        allowNull:false
    },

    policy:{
        type:DataTypes.STRING
    },

    status:{
        type:DataTypes.STRING,
        defaultValue:"PENDING"
    },

    hash:{
        type:DataTypes.STRING
    },

    blockchainTxId:{
        type:DataTypes.STRING
    },

    organization:{
        type:DataTypes.STRING,
        defaultValue:"Org1"
    }

});


module.exports = Transaction;
