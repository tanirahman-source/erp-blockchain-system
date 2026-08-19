const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");

const getContract = require("./fabric");

const app = express();

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, "public")));

// SHA-256 Hash Function
function generateHash(transaction) {
    return crypto
        .createHash("sha256")
        .update(JSON.stringify(transaction))
        .digest("hex");

// Policy Engine
function validatePolicy(transaction){

    const amount = Number(transaction.amount);

    if(amount < 10000){

        return {
            approved: true,
            policy: "AUTO_APPROVAL",
            requiredApproval: "None"
        };

    }

    else if(amount >= 10000 && amount < 100000){

        return {
            approved: false,
            policy: "MANAGER_APPROVAL_REQUIRED",
            requiredApproval: "Manager"
        };

    }

    else{

        return {
            approved: false,
            policy: "MULTI_ORGANIZATION_APPROVAL_REQUIRED",
            requiredApproval: "Manager + Auditor"
        };

    }

}
}

// Anchor Transaction
app.post("/anchor", async (req, res) => {

    try {

       const transaction = req.body;


// Policy validation
const policyResult = validatePolicy(transaction);


if(!policyResult.approved){

    return res.json({

        message:"Transaction blocked by policy",
        policy:policyResult

    });

}


const hash = generateHash(transaction);

        const contract = await getContract();

        const result = await contract.submitTransaction(
            "CreateAnchor",
            transaction.transactionId,
            hash,
            "Org1",
            transaction.status
        );

        console.log("Fabric Response:");
        console.log(result.toString());

        res.json({
            message: "Transaction anchored successfully",
            hash: hash,
            blockchain: JSON.parse(result.toString())
        });

    } catch (error) {

        console.error(error);

        res.status(500).json({
            error: error.message
        });

    }

});

// Health Check API
app.get("/health", (req, res) => {
    res.json({
        status: "Running",
        service: "ERP Blockchain API"
    });
});

app.listen(3000, () => {
    console.log("ERP Blockchain API running on port 3000");
});
