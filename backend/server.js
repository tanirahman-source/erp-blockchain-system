const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const sequelize = require("./config/database");
const getContract = require("./fabric");

// Database Models
const Transaction = require("./models/Transaction");
const Approval = require("./models/Approval");
const AuditLog = require("./models/AuditLog");
const User = require("./models/User");
const Notification = require("./models/Notification");
const Organization = require("./models/Organization");

const app = express();

app.use(cors());
app.use(express.json());
// Serve landing page first
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "home.html"));
});

// Serve existing dashboard explicitly
app.get("/dashboard", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Static assets
app.use(express.static(path.join(__dirname, "public")));

// ======================================
// Database Sync
// ======================================

sequelize.sync()
.then(() => {
    console.log("Database tables synced");
})
.catch((err) => {
    console.log("Database Sync Error:", err);
});


// ======================================
// SHA-256 Hash Generator
// ======================================

function generateHash(transaction) {

    const canonicalTransaction = {
        transactionId: transaction.transactionId,
        supplier: transaction.supplier,
        amount: Number(transaction.amount),
        organization: transaction.organization || "Org1",
        status: transaction.status || "APPROVED"
    };

    return crypto
        .createHash("sha256")
        .update(JSON.stringify(canonicalTransaction))
        .digest("hex");
}


// ======================================
// Policy Engine
// ======================================

function validatePolicy(transaction) {

    const amount = Number(transaction.amount);

    if (amount < 10000) {

        return {
            approved: true,
            policy: "AUTO_APPROVAL",
            requiredApproval: "None"
        };

    } else if (
        amount >= 10000 &&
        amount < 100000
    ) {

        return {
            approved: false,
            policy: "MANAGER_APPROVAL_REQUIRED",
            requiredApproval: "Manager"
        };

    } else {

        return {
            approved: false,
            policy: "MULTI_ORGANIZATION_APPROVAL_REQUIRED",
            requiredApproval: "Manager + Auditor"
        };

    }
}


// ======================================
// Health Check
// ======================================



// ======================================
// RBAC / Authentication Middleware
// ======================================


// In-memory sessions for the current demo deployment.
// For production, replace with Redis/database-backed sessions.
const activeSessions = new Map();

function createSession(user) {
    const token = crypto.randomBytes(32).toString("hex");

    activeSessions.set(token, {
        id: user.id,
        username: user.username,
        role: user.role,
        organization: user.organization,
        createdAt: Date.now()
    });

    return token;
}


// ======================================================
// NOTIFICATION HELPER
// ======================================================

async function createNotification({
    userId,
    transactionId = null,
    type,
    title,
    message
}) {

    try {

        if (!userId || !type || !title || !message) {

            console.warn(
                "Notification skipped: missing required fields"
            );

            return null;
        }

        const notification =
            await Notification.create({

                userId,
                transactionId,
                type,
                title,
                message,
                isRead: false

            });

        console.log(
            `Notification created: ${type} -> User ${userId}`
        );

        return notification;

    } catch (error) {

        // Notification failure must NOT break
        // the existing ERP / approval flow.

        console.error(
            "Notification creation failed:",
            error.message
        );

        return null;
    }
}


function authenticate(req, res, next) {

    const authHeader = req.headers.authorization || "";

    if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            error: "Authentication required"
        });
    }

    const token = authHeader.substring(7);
    const session = activeSessions.get(token);

    if (!session) {
        return res.status(401).json({
            success: false,
            error: "Invalid or expired session"
        });
    }

    req.user = session;
    next();
}

function authorize(...allowedRoles) {

    return function (req, res, next) {

        if (!req.user) {
            return res.status(401).json({
                success: false,
                error: "Authentication required"
            });
        }

        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                error: "Access denied",
                requiredRoles: allowedRoles,
                currentRole: req.user.role
            });
        }

        next();
    };
}

function organizationAccess(req, res, next) {

    const requestedOrg =
        req.body.organization ||
        req.query.organization ||
        req.params.organization;

    if (!requestedOrg) {
        return next();
    }

    if (req.user.role === "SYSTEM_ADMIN") {
        return next();
    }

    if (requestedOrg !== req.user.organization) {
        return res.status(403).json({
            success: false,
            error: "Organization access denied",
            userOrganization: req.user.organization,
            requestedOrganization: requestedOrg
        });
    }

    next();
}


// ======================================
// Authentication - Login
// ======================================

app.post("/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                success: false,
                error: "Username and password are required"
            });
        }

        const user = await User.findOne({
            where: {
                username,
                status: "ACTIVE"
            }
        });

        if (!user) {
            return res.status(401).json({
                success: false,
                error: "Invalid username or password"
            });
        }

        const passwordValid = await bcrypt.compare(
            password,
            user.passwordHash
        );

        if (!passwordValid) {
            return res.status(401).json({
                success: false,
                error: "Invalid username or password"
            });
        }

        const token = createSession(user);

        return res.json({
            success: true,
            message: "Login successful",
            token,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                organization: user.organization,
                status: user.status
            }
        });

    } catch (error) {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            error: "Login failed"
        });
    }
});


// ======================================
// Authentication - Registration
// ======================================

app.post("/register", async (req, res) => {
    try {
        const {
            username,
            email,
            password,
            confirmPassword,
            organization
        } = req.body;

        if (
            !username ||
            !email ||
            !password ||
            !confirmPassword ||
            !organization
        ) {
            return res.status(400).json({
                success: false,
                error: "All registration fields are required"
            });
        }

        if (!/^[a-zA-Z0-9_]{4,30}$/.test(username)) {
            return res.status(400).json({
                success: false,
                error:
                    "Username must be 4-30 characters and contain only letters, numbers or underscore"
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).json({
                success: false,
                error: "Please enter a valid work email"
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                success: false,
                error: "Password must contain at least 8 characters"
            });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({
                success: false,
                error: "Passwords do not match"
            });
        }

        if (!["Org1", "Org2"].includes(organization)) {
            return res.status(400).json({
                success: false,
                error: "Invalid organization"
            });
        }

        const existingUsername = await User.findOne({
            where: { username }
        });

        if (existingUsername) {
            return res.status(409).json({
                success: false,
                error: "Username already exists"
            });
        }

        const existingEmail = await User.findOne({
            where: { email }
        });

        if (existingEmail) {
            return res.status(409).json({
                success: false,
                error: "Email already registered"
            });
        }

        const passwordHash =
            await bcrypt.hash(password, 12);

        const user = await User.create({
            username,
            email,
            passwordHash,
            role: "USER",
            organization,
            status: "ACTIVE"
        });

        return res.status(201).json({
            success: true,
            message:
                "Registration successful. You can now sign in.",
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                role: user.role,
                organization: user.organization,
                status: user.status
            }
        });

    } catch (error) {
        console.error("Registration error:", error);

        return res.status(500).json({
            success: false,
            error: "Registration failed"
        });
    }
});


app.get("/health", (req, res) => {

    res.json({
        status: "Running",
        service: "ERP Blockchain API"
    });

});


// ======================================
// Anchor Transaction
// ======================================

app.post(
    "/anchor",
    authenticate,
    authorize(
        "USER",
        "MANAGER",
        "ORG_ADMIN",
        "SYSTEM_ADMIN"
    ),
    organizationAccess,
    async (req, res) => {

    try {

        const transaction = req.body;

        // Resolve organization from authenticated user
        const transactionOrganization =
            transaction.organization ||
            req.user.organization ||
            "Org1";

        // Policy validation
        const policyResult =
            validatePolicy(transaction);

        const hash =
            generateHash(transaction);

        console.log(
            "Before database save"
        );

        // Save transaction first
        await Transaction.create({

            transactionId:
                transaction.transactionId,

            supplier:
                transaction.supplier,

            amount:
                transaction.amount,

            policy:
                policyResult.policy,

            status:
                policyResult.approved
                    ? "APPROVED"
                    : "PENDING",

            hash:
                hash,

            organization:
                transactionOrganization

        });

        console.log(
            "After database save"
        );

        // Create Audit Log
        await AuditLog.create({

            transactionId:
                transaction.transactionId,

            event:
                "POLICY_EVALUATION",

            status:
                policyResult.approved
                    ? "APPROVED"
                    : "PENDING",

            description:
                policyResult.policy

        });


        // ======================================
        // Approval Required
        // ======================================

        if (!policyResult.approved) {

            const requiredRoles =
                policyResult.requiredApproval
                    .split("+")
                    .map(
                        role => role.trim()
                    );

            for (
                const role of requiredRoles
            ) {

                await Approval.create({

                    transactionId:
                        transaction.transactionId,

                    role:
                        role,

                    status:
                        "PENDING"

                });

                // ======================================
                // CREATE APPROVAL NOTIFICATIONS
                // ======================================

                const approvers =
                    await User.findAll({

                        where: {

                            role:
                                role.toUpperCase(),

                            organization:
                                transactionOrganization,

                            status:
                                "ACTIVE"

                        }

                    });

                console.log(
                    "NOTIFICATION APPROVERS =",
                    approvers.map(a => ({
                        id: a.id,
                        username: a.username,
                        role: a.role,
                        organization: a.organization
                    }))
                );

                for (
                    const approver of approvers
                ) {

                    await createNotification({

                        userId:
                            approver.id,

                        transactionId:
                            transaction.transactionId,

                        type:
                            "APPROVAL_REQUIRED",

                        title:
                            "Approval Required",

                        message:
                            `Transaction ${transaction.transactionId} requires ${role} approval.`

                    });

                }

            }

            return res.json({

                message:
                    "Approval Required",

                policy:
                    policyResult,

                transactionId:
                    transaction.transactionId,

                requiredRoles:
                    requiredRoles

            });

        }


        // ======================================
        // Blockchain Anchor
        // ======================================

        const contract =
            await getContract();

        const result =
            await contract.submitTransaction(

                "CreateAnchor",

                transaction.transactionId,

                hash,

                "Org1",

                "APPROVED"

            );

        const response =
            Buffer
                .from(result)
                .toString("utf8");


        await Transaction.update(

            {
                blockchainTxId:
                    transaction.transactionId
            },

            {
                where: {
                    transactionId:
                        transaction.transactionId
                }
            }

        );


        await AuditLog.create({

            transactionId:
                transaction.transactionId,

            event:
                "BLOCKCHAIN_ANCHOR",

            status:
                "COMPLETED",

            description:
                "Transaction anchored on Hyperledger Fabric"

        });


        return res.json({

            message:
                "Transaction anchored successfully",

            transactionId:
                transaction.transactionId,

            policy:
                policyResult,

            hash:
                hash,

            blockchain:
                JSON.parse(response)

        });


    } catch (error) {

        console.log(
            "ERROR NAME:",
            error.name
        );

        console.log(
            "ERROR MESSAGE:",
            error.message
        );

        console.log(
            "ERROR DETAILS:",
            error.errors
        );

        return res.status(500).json({

            error:
                error.message

        });

    }

});


// ======================================
// Get Anchor by Transaction ID
// ======================================

app.get("/anchor/:txId", async (req, res) => {

    try {

        const contract =
            await getContract();

        const result =
            await contract.evaluateTransaction(

                "GetAnchor",

                req.params.txId

            );

        const response =
            Buffer
                .from(result)
                .toString("utf8");

        return res.json(
            JSON.parse(response)
        );


    } catch (error) {

        console.error(error);

        return res.status(500).json({

            error:
                error.message

        });

    }

});


// ======================================
// Verify Transaction (Auto Hash)
// ======================================

app.post("/verify", async (req, res) => {

    try {

        const {
            transactionId,
            supplier,
            amount,
            status
        } = req.body;

        const transaction = {

            transactionId,
            supplier,
            amount,
            status

        };

        const hash =
            generateHash(transaction);

        const contract =
            await getContract();

        const result =
            await contract.evaluateTransaction(

                "VerifyAnchor",

                transactionId,

                hash

            );

        const verifyResult =
            Buffer
                .from(result)
                .toString("utf8");

        return res.json({

            transactionId,

            hash,

            result:
                verifyResult

        });


    } catch (error) {

        console.error(error);

        return res.status(500).json({

            error:
                error.message

        });

    }

});


// ======================================
// Verify Integrity
// ======================================

app.post("/anchor/verify", async (req, res) => {

    try {

        const {
            transactionId,
            txId,
            hash
        } = req.body;

        // Support both transactionId and txId
        const id =
            transactionId || txId;

        if (!id) {

            return res.status(400).json({

                success: false,

                error:
                    "transactionId is required"

            });

        }

        // ======================================
        // Get current transaction from PostgreSQL
        // ======================================

        const transaction =
            await Transaction.findOne({

                where: {
                    transactionId: id
                }

            });

        if (!transaction) {

            return res.status(404).json({

                success: false,

                error:
                    "Transaction not found"

            });

        }

        // ======================================
        // Recalculate hash from canonical ERP data
        // ======================================

        const currentHash =
            generateHash({
                transactionId: transaction.transactionId,
                supplier: transaction.supplier,
                amount: transaction.amount,
                organization: transaction.organization,
                status: transaction.status
            });

        // ======================================
        // Connect to Hyperledger Fabric
        // ======================================

        const contract =
            await getContract();

        // ======================================
        // Retrieve immutable Fabric anchor
        // ======================================

        const fabricAnchorResult =
            await contract.evaluateTransaction(

                "GetAnchor",

                id

            );

        const fabricAnchor =
            JSON.parse(
                Buffer
                    .from(fabricAnchorResult)
                    .toString("utf8")
            );

        const fabricHash =
            fabricAnchor.hash;

        // ======================================
        // Compare CURRENT ERP hash
        // against IMMUTABLE Fabric hash
        // ======================================

        const verified =
            currentHash === fabricHash;

        // ======================================
        // Audit result
        // ======================================

        await AuditLog.create({

            transactionId:
                id,

            event:
                "INTEGRITY_VERIFICATION",

            status:
                verified
                    ? "VERIFIED"
                    : "FAILED",

            description:
                verified
                    ? "Current ERP transaction hash matches Hyperledger Fabric ledger hash"
                    : "Transaction tampering detected: current ERP hash does not match Hyperledger Fabric ledger hash"

        });

        // ======================================
        // Response
        // ======================================

        return res.json({

            success: true,

            transactionId:
                id,

            storedErpHash:
                transaction.hash || null,

            currentErpHash:
                currentHash,

            fabricHash:
                fabricHash,

            fabricStatus:
                verified
                    ? "VERIFIED"
                    : "TAMPERED",

            verification:
                verified
                    ? "VERIFIED"
                    : "FAILED",

            integrity:
                verified,

            tamperingDetected:
                !verified

        });

    } catch (error) {

        console.error(
            "INTEGRITY VERIFICATION ERROR:",
            error
        );

        return res.status(500).json({

            success: false,

            error:
                error.message

        });

    }

});

// ======================================
// Get Transaction
// ======================================

app.post("/get", async (req, res) => {

    try {

        const {
            transactionId
        } = req.body;

        const contract =
            await getContract();

        const result =
            await contract.evaluateTransaction(

                "GetAnchor",

                transactionId

            );

        const response =
            Buffer
                .from(result)
                .toString("utf8");

        return res.json(
            JSON.parse(response)
        );


    } catch (error) {

        console.error(error);

        return res.status(500).json({

            error:
                error.message

        });

    }

});


// ======================================
// Approve Transaction
// ======================================

app.post(
    "/approval/approve",
    authenticate,
    authorize(
        "MANAGER",
        "AUDITOR",
        "ORG_ADMIN",
        "SYSTEM_ADMIN"
    ),
    organizationAccess,
    async (req, res) => {

        try {

            const {
                transactionId,
                role
            } = req.body;

            // Always derive approver identity from the
            // authenticated session. Do not trust client input.
            const approvedBy = req.user.username;


            // ======================================
            // Validate request
            // ======================================

            if (
                !transactionId ||
                !role ||
                !approvedBy
            ) {

                return res.status(400).json({

                    message:
                        "transactionId, role and approvedBy are required"

                });

            }


            // ======================================
            // Get transaction
            // ======================================

            const transaction =
                await Transaction.findOne({

                    where: {
                        transactionId:
                            transactionId
                    }

                });


            if (!transaction) {

                return res.status(404).json({

                    message:
                        "Transaction not found"

                });

            }


            // ======================================
            // Already Anchored
            // ======================================

            if (
                transaction.status ===
                    "APPROVED" &&
                transaction.blockchainTxId
            ) {

                return res.status(400).json({

                    message:
                        "Transaction already approved and anchored",

                    transactionId:
                        transactionId

                });

            }


            // ======================================
            // Find Pending Approval
            // ======================================

            const approval =
                await Approval.findOne({

                    where: {

                        transactionId:
                            transactionId,

                        role:
                            role,

                        status:
                            "PENDING"

                    }

                });


            if (!approval) {

                return res.status(400).json({

                    message:
                        "No pending approval found for this role",

                    transactionId:
                        transactionId,

                    role:
                        role

                });

            }


            // ======================================
            // Complete Current Approval
            // ======================================

            await Approval.update(

                {

                    status:
                        "APPROVED",

                    approvedBy:
                        approvedBy,

                    approvedAt:
                        new Date()

                },

                {

                    where: {

                        transactionId:
                            transactionId,

                        role:
                            role,

                        status:
                            "PENDING"

                    }

                }

            );


            // ======================================
            // Approval Audit Log
            // ======================================

            await AuditLog.create({

                transactionId:
                    transactionId,

                event:
                    "APPROVAL_COMPLETED",

                status:
                    "APPROVED",

                description:
                    `${role} approved by ${approvedBy}`

            });


            // ======================================
            // Check Remaining Approvals
            // ======================================

            const remainingApprovals =
                await Approval.count({

                    where: {

                        transactionId:
                            transactionId,

                        status:
                            "PENDING"

                    }

                });


            // ======================================
            // Additional Approval Required
            // ======================================

            if (
                remainingApprovals > 0
            ) {

                await Transaction.update(

                    {

                        status:
                            "PENDING"

                    },

                    {

                        where: {

                            transactionId:
                                transactionId

                        }

                    }

                );


                const remainingApprovalRecords =
                    await Approval.findAll({

                        where: {

                            transactionId:
                                transactionId,

                            status:
                                "PENDING"

                        }

                    });


                const remainingRoles =
                    remainingApprovalRecords.map(

                        approval =>
                            approval.role

                    );


                return res.json({

                    message:
                        "Approval recorded. Additional approval required.",

                    transactionId:
                        transactionId,

                    currentApproval: {

                        role:
                            role,

                        approvedBy:
                            approvedBy,

                        status:
                            "APPROVED"

                    },

                    remainingApprovals:
                        remainingApprovals,

                    remainingRoles:
                        remainingRoles,

                    transactionStatus:
                        "PENDING"

                });

            }


            // ======================================
            // ALL APPROVALS COMPLETED
            // ======================================

            await Transaction.update(

                {

                    status:
                        "APPROVED"

                },

                {

                    where: {

                        transactionId:
                            transactionId

                    }

                }

            );


            // ======================================
            // Get Updated Transaction
            // ======================================

            const approvedTransaction =
                await Transaction.findOne({

                    where: {

                        transactionId:
                            transactionId

                    }

                });


            // ======================================
            // Generate Final Hash
            // ======================================

            const hash =
                generateHash(
                    approvedTransaction
                );


            // ======================================
            // Hyperledger Fabric Anchor
            // ======================================

            const contract =
                await getContract();


            const result =
                await contract.submitTransaction(

                    "CreateAnchor",

                    approvedTransaction.transactionId,

                    hash,

                    "Org1",

                    "APPROVED"

                );


            const response =
                Buffer
                    .from(result)
                    .toString("utf8");


            // ======================================
            // Save Blockchain Information
            // ======================================

            await Transaction.update(

                {

                    blockchainTxId:
                        approvedTransaction.transactionId,

                    hash:
                        hash

                },

                {

                    where: {

                        transactionId:
                            transactionId

                    }

                }

            );


            // ======================================
            // Blockchain Audit Log
            // ======================================

            await AuditLog.create({

                transactionId:
                    transactionId,

                event:
                    "BLOCKCHAIN_ANCHOR",

                status:
                    "COMPLETED",

                description:
                    "All required approvals completed. Transaction anchored on Hyperledger Fabric"

            });


            // ======================================
            // Final Response
            // ======================================

            return res.json({

                message:
                    "All approvals completed and transaction anchored successfully",

                transactionId:
                    transactionId,

                approvals:
                    "COMPLETED",

                blockchain:
                    JSON.parse(response)

            });


        } catch (error) {

            console.error(
                "APPROVAL ERROR:",
                error
            );

            return res.status(500).json({

                message:
                    "Approval processing failed",

                error:
                    error.message

            });

        }

    }
);


// ======================================
// Transaction History
// ======================================

app.post("/history", async (req, res) => {

    try {

        const {
            transactionId
        } = req.body;

        const contract =
            await getContract();

        const result =
            await contract.evaluateTransaction(

                "GetHistory",

                transactionId

            );

        const history =
            Buffer
                .from(result)
                .toString("utf8");

        return res.json(
            JSON.parse(history)
        );


    } catch (error) {

        console.error(error);

        return res.status(500).json({

            error:
                error.message

        });

    }

});


// ======================================
// Pending Approval Transactions
// ======================================

app.get(
    "/approval/pending",
    authenticate,
    authorize(
        "MANAGER",
        "AUDITOR",
        "ORG_ADMIN",
        "SYSTEM_ADMIN"
    ),
    async (req, res) => {

        try {

            const pendingApprovals =
                await Approval.findAll({

                    where: {
                        status:
                            "PENDING"
                    },

                    order: [
                        ["createdAt", "ASC"]
                    ]

                });


            const grouped = {};


            pendingApprovals.forEach(
                approval => {

                    if (
                        !grouped[
                            approval.transactionId
                        ]
                    ) {

                        grouped[
                            approval.transactionId
                        ] = [];

                    }

                    grouped[
                        approval.transactionId
                    ].push(
                        approval.role
                    );

                }
            );


            const result =
                Object.entries(grouped).map(

                    (
                        [
                            transactionId,
                            roles
                        ]
                    ) => ({

                        transactionId,

                        requiredRoles:
                            roles

                    })

                );


            return res.json({

                success:
                    true,

                pending:
                    result

            });


        } catch (error) {

            console.error(
                "Pending Approval Error:",
                error
            );

            return res.status(500).json({

                success:
                    false,

                error:
                    error.message

            });

        }

    }
);


// ======================================
// Manager Dashboard Approvals
// ======================================

app.get(
    "/manager/approvals",
    authenticate,
    authorize("MANAGER"),
    async (req, res) => {

        try {

            const approvals =
                await Approval.findAll({
                    where: {
                        role: "Manager",
                        status: "PENDING"
                    },
                    order: [
                        ["createdAt", "ASC"]
                    ]
                });

            const transactionIds =
                approvals.map(
                    approval =>
                        approval.transactionId
                );

            if (transactionIds.length === 0) {

                return res.json({
                    success: true,
                    organization:
                        req.user.organization,
                    approvals: []
                });

            }

            const transactions =
                await Transaction.findAll({
                    where: {
                        transactionId:
                            transactionIds,
                        organization:
                            req.user.organization
                    },
                    order: [
                        ["createdAt", "ASC"]
                    ]
                });

            const transactionMap =
                new Map(
                    transactions.map(
                        transaction => [
                            transaction.transactionId,
                            transaction
                        ]
                    )
                );

            const result =
                approvals
                    .filter(approval =>
                        transactionMap.has(
                            approval.transactionId
                        )
                    )
                    .map(approval => {

                        const transaction =
                            transactionMap.get(
                                approval.transactionId
                            );

                        return {
                            transactionId:
                                transaction.transactionId,

                            supplier:
                                transaction.supplier,

                            amount:
                                transaction.amount,

                            policy:
                                transaction.policy,

                            status:
                                transaction.status,

                            organization:
                                transaction.organization,

                            createdAt:
                                transaction.createdAt,

                            approvalRole:
                                approval.role,

                            approvalStatus:
                                approval.status
                        };

                    });

            return res.json({

                success: true,

                organization:
                    req.user.organization,

                approvals:
                    result

            });

        } catch (error) {

            console.error(
                "Manager Approvals Error:",
                error
            );

            return res.status(500).json({

                success: false,

                error:
                    error.message

            });

        }

    }
);


// ======================================
// Dashboard Statistics
// ======================================

app.get(
    "/dashboard/stats",
    async (req, res) => {

        try {

            const totalTransactions =
                await Transaction.count();


            const approved =
                await Transaction.count({

                    where: {
                        status:
                            "APPROVED"
                    }

                });


            const pending =
                await Transaction.count({

                    where: {
                        status:
                            "PENDING"
                    }

                });


            const rejected =
                await Transaction.count({

                    where: {
                        status:
                            "REJECTED"
                    }

                });


            const blockchainAnchored =
                await Transaction.count({

                    where: {

                        blockchainTxId: {

                            [
                                require("sequelize").Op.ne
                            ]:
                                null

                        }

                    }

                });


            const integrityVerified =
                await AuditLog.count({

                    where: {

                        event:
                            "INTEGRITY_VERIFICATION",

                        status:
                            "VERIFIED"

                    }

                });


            const managerApprovalRequired =
                await Transaction.count({

                    where: {

                        policy:
                            "MANAGER_APPROVAL_REQUIRED"

                    }

                });


            const multiOrganizationApprovalRequired =
                await Transaction.count({

                    where: {

                        policy:
                            "MULTI_ORGANIZATION_APPROVAL_REQUIRED"

                    }

                });


            const autoApproval =
                await Transaction.count({

                    where: {

                        policy:
                            "AUTO_APPROVAL"

                    }

                });


            return res.json({

                success:
                    true,

                stats: {

                    totalTransactions,

                    approved,

                    pending,

                    rejected,

                    blockchainAnchored,

                    integrityVerified,

                    managerApprovalRequired,

                    multiOrganizationApprovalRequired,

                    autoApproval

                }

            });


        } catch (error) {

            console.error(
                "Dashboard Stats Error:",
                error
            );

            return res.status(500).json({

                success:
                    false,

                error:
                    error.message

            });

        }

    }
);


// ======================================
// Dynamic Transaction Timeline
// ======================================

app.get(
    "/timeline/:txId",
    async (req, res) => {

        try {

            const txId =
                req.params.txId;


            // ======================================
            // LOAD TRANSACTION
            // ======================================

            const transaction =
                await Transaction.findOne({

                    where: {

                        transactionId:
                            txId

                    }

                });


            if (!transaction) {

                return res.status(404).json({

                    success:
                        false,

                    error:
                        "Transaction not found"

                });

            }


            // ======================================
            // LOAD AUDIT LOGS
            // ======================================

            const auditLogs =
                await AuditLog.findAll({

                    where: {

                        transactionId:
                            txId

                    },

                    order: [
                        ["createdAt", "ASC"]
                    ]

                });


            // ======================================
            // LOAD APPROVAL RECORDS
            // ======================================

            const approvalRecords =
                await Approval.findAll({

                    where: {

                        transactionId:
                            txId

                    },

                    order: [
                        ["createdAt", "ASC"]
                    ]

                });


            // ======================================
            // LOAD BLOCKCHAIN ANCHOR
            // ======================================

            let anchor = null;


            try {

                const contract =
                    await getContract();


                const result =
                    await contract.evaluateTransaction(

                        "GetAnchor",

                        txId

                    );


                const raw =
                    Buffer
                        .from(result)
                        .toString("utf8")
                        .trim();


                if (raw) {

                    anchor =
                        JSON.parse(raw);

                }


            } catch (error) {

                console.log(
                    "Anchor lookup:",
                    error.message
                );

            }


            // ======================================
            // TRANSACTION STATE
            // ======================================

            const policy =
                String(

                    transaction.policy ||
                    "UNKNOWN"

                ).toUpperCase();


            const transactionStatus =
                String(

                    transaction.status ||
                    "PENDING"

                ).toUpperCase();


            // ======================================
            // BUILD TIMELINE
            // ======================================

            const timeline = [];


            // ======================================
            // STEP 01 — ERP TRANSACTION
            // ======================================

            timeline.push({

                event:
                    "ERP Transaction Created",

                status:
                    "COMPLETED",

                transactionId:
                    txId

            });


            // ======================================
            // STEP 02 — POLICY EVALUATION
            // ======================================

            timeline.push({

                event:
                    "Policy Evaluation",

                status:
                    policy,

                decision:
                    policy,

                amount:
                    transaction.amount

            });


            // ======================================
            // APPROVAL STATE
            // ======================================

            const pendingApprovals =
                approvalRecords.filter(

                    approval =>
                        String(
                            approval.status ||
                            ""
                        ).toUpperCase() ===
                        "PENDING"

                );


            const completedApprovals =
                approvalRecords.filter(

                    approval =>
                        String(
                            approval.status ||
                            ""
                        ).toUpperCase() ===
                        "APPROVED"

                );


            // ======================================
            // STEP 03 — AUTO APPROVAL
            // ======================================

            if (
                policy ===
                "AUTO_APPROVAL"
            ) {

                timeline.push({

                    event:
                        "Automatic Approval",

                    status:
                        "APPROVED",

                    type:
                        "approval",

                    description:
                        "Transaction automatically approved by policy engine"

                });

            }


            // ======================================
            // STEP 03 — MANAGER APPROVAL
            // ======================================

            if (
                policy ===
                "MANAGER_APPROVAL_REQUIRED"
            ) {

                const managerRecords =
                    approvalRecords.filter(

                        approval =>
                            String(
                                approval.role ||
                                ""
                            ).toLowerCase() ===
                            "manager"

                    );


                if (
                    managerRecords.length > 0
                ) {

                    for (
                        const approval
                        of managerRecords
                    ) {

                        const approvalStatus =
                            String(

                                approval.status ||
                                "PENDING"

                            ).toUpperCase();


                        timeline.push({

                            event:
                                "Manager Approval",

                            status:
                                approvalStatus ===
                                "APPROVED"
                                    ? "APPROVED"
                                    : "PENDING",

                            type:
                                "approval",

                            description:
                                approvalStatus ===
                                "APPROVED"
                                    ? `Manager approved by ${approval.approvedBy || "authorized user"}`
                                    : "Manager approval required"

                        });

                    }

                } else {

                    timeline.push({

                        event:
                            "Manager Approval",

                        status:
                            "PENDING",

                        type:
                            "approval",

                        description:
                            "Manager approval required"

                    });

                }

            }


            // ======================================
            // STEP 03+ — MULTI-ORGANIZATION
            // ======================================

            if (
                policy ===
                "MULTI_ORGANIZATION_APPROVAL_REQUIRED"
            ) {

                if (
                    approvalRecords.length === 0
                ) {

                    timeline.push({

                        event:
                            "Multi-Organization Approval",

                        status:
                            "PENDING",

                        type:
                            "approval",

                        description:
                            "Manager and Auditor approval required"

                    });

                } else {

                    for (
                        const approval
                        of approvalRecords
                    ) {

                        const approvalStatus =
                            String(

                                approval.status ||
                                "PENDING"

                            ).toUpperCase();


                        const roleName =
                            approval.role ||
                            "Organization";


                        timeline.push({

                            event:
                                `${roleName} Approval`,

                            status:
                                approvalStatus ===
                                "APPROVED"
                                    ? "APPROVED"
                                    : "PENDING",

                            type:
                                "approval",

                            description:
                                approvalStatus ===
                                "APPROVED"
                                    ? `${roleName} approved by ${approval.approvedBy || "authorized user"}`
                                    : `${roleName} approval required`

                        });

                    }

                }

            }


            // ======================================
            // DETERMINE BLOCKCHAIN STATE
            // ======================================

            let blockchainCompleted =
                Boolean(anchor);


            if (!blockchainCompleted) {

                blockchainCompleted =
                    Boolean(
                        transaction.blockchainTxId
                    );

            }


            if (!blockchainCompleted) {

                const anchorLog =
                    auditLogs.find(

                        log =>
                            log.event ===
                            "BLOCKCHAIN_ANCHOR"

                    );


                if (
                    anchorLog &&
                    String(
                        anchorLog.status ||
                        ""
                    ).toUpperCase() ===
                    "COMPLETED"
                ) {

                    blockchainCompleted =
                        true;

                }

            }


            // ======================================
            // BLOCKCHAIN ANCHOR
            // ======================================

            if (
                blockchainCompleted
            ) {

                timeline.push({

                    event:
                        "Blockchain Anchor",

                    status:
                        "COMPLETED",

                    blockchainTxId:
                        anchor?.txId ||
                        transaction.blockchainTxId ||
                        txId,

                    hash:
                        anchor?.hash ||
                        transaction.hash ||
                        null,

                    organization:
                        anchor?.organization ||
                        transaction.organization ||
                        "Org1"

                });

            } else {

                timeline.push({

                    event:
                        "Blockchain Anchor",

                    status:
                        "WAITING",

                    description:
                        "Waiting for required approval before blockchain anchoring"

                });

            }


            // ======================================
            // INTEGRITY VERIFICATION
            // ======================================

            const integrityLogs =
                auditLogs.filter(

                    log =>
                        log.event ===
                        "INTEGRITY_VERIFICATION"

                );


            const latestIntegrity =
                integrityLogs.length > 0

                    ? integrityLogs[
                        integrityLogs.length - 1
                    ]

                    : null;


            const integrityStatus =
                String(

                    latestIntegrity?.status ||
                    ""

                ).toUpperCase();


            const integrityCompleted =
                integrityStatus ===
                    "VERIFIED" ||
                integrityStatus ===
                    "COMPLETED" ||
                integrityStatus ===
                    "SUCCESS";


            // ======================================
            // INTEGRITY TIMELINE STEP
            // ======================================

            if (
                integrityCompleted
            ) {

                timeline.push({

                    event:
                        "INTEGRITY_VERIFICATION",

                    status:
                        "VERIFIED"

                });

            } else {

                timeline.push({

                    event:
                        "INTEGRITY_VERIFICATION",

                    status:
                        "WAITING"

                });

            }


            // ======================================
            // AUDIT COMPLETION
            // ======================================

            const auditCompleted =
                blockchainCompleted &&
                integrityCompleted &&
                transactionStatus ===
                    "APPROVED";


            // ======================================
            // FINAL AUDIT STEP
            // ======================================

            if (
                auditCompleted
            ) {

                timeline.push({

                    event:
                        "Audit Completed",

                    status:
                        "COMPLETED"

                });

            } else {

                timeline.push({

                    event:
                        "Audit Completed",

                    status:
                        "WAITING"

                });

            }


            // ======================================
            // RESPONSE
            // ======================================

            return res.json({

                success:
                    true,

                transactionId:
                    txId,

                policy:
                    policy,

                transactionStatus:
                    transactionStatus,

                createdAt:
                    transaction.createdAt,

                timeline:
                    timeline

            });


        } catch (error) {

            console.error(
                "Timeline Error:",
                error
            );

            return res.status(500).json({

                success:
                    false,

                error:
                    error.message

            });

        }

    }
);


// ======================================
// PostgreSQL Connection
// ======================================

sequelize.authenticate()
.then(() => {

    console.log(
        "PostgreSQL Connected"
    );

})
.catch(err => {

    console.log(
        "Database Error:",
        err
    );

});


// ======================================
// Start Server
// ======================================

const PORT = 3000;


// ======================================================
// NOTIFICATIONS
// ======================================================

app.get(
    "/notifications",
    authenticate,
    async (req, res) => {

        try {

            const notifications =
                await Notification.findAll({

                    where: {
                        userId: req.user.id
                    },

                    order: [
                        ["createdAt", "DESC"]
                    ],

                    limit: 50

                });

            return res.json({

                success: true,

                notifications

            });

        } catch (error) {

            console.error(
                "Notification fetch failed:",
                error.message
            );

            return res.status(500).json({

                success: false,

                error:
                    error.message

            });

        }

    }
);


app.listen(
    PORT,
    () => {

        console.log(
            `ERP Blockchain API running on port ${PORT}`
        );

    }
);
