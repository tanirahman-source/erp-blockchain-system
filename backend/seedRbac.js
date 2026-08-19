const sequelize = require("./config/database");
const bcrypt = require("bcryptjs");

const User = require("./models/User");
const Organization = require("./models/Organization");

async function seed() {
    try {
        await sequelize.authenticate();

        console.log("Database connected.");

        // Organizations
        const organizations = [
            {
                name: "Org1",
                mspId: "Org1MSP",
                status: "ACTIVE"
            },
            {
                name: "Org2",
                mspId: "Org2MSP",
                status: "ACTIVE"
            }
        ];

        for (const org of organizations) {
            await Organization.findOrCreate({
                where: { name: org.name },
                defaults: org
            });
        }

        // Demo accounts
        const accounts = [
            {
                username: "systemadmin",
                email: "systemadmin@erp.local",
                password: "Admin@123",
                role: "SYSTEM_ADMIN",
                organization: "System"
            },
            {
                username: "org1admin",
                email: "org1admin@erp.local",
                password: "Org1Admin@123",
                role: "ORG_ADMIN",
                organization: "Org1"
            },
            {
                username: "org1manager",
                email: "org1manager@erp.local",
                password: "Manager@123",
                role: "MANAGER",
                organization: "Org1"
            },
            {
                username: "org1user",
                email: "org1user@erp.local",
                password: "User@123",
                role: "USER",
                organization: "Org1"
            },
            {
                username: "org2admin",
                email: "org2admin@erp.local",
                password: "Org2Admin@123",
                role: "ORG_ADMIN",
                organization: "Org2"
            },
            {
                username: "org2manager",
                email: "org2manager@erp.local",
                password: "Manager2@123",
                role: "MANAGER",
                organization: "Org2"
            },
            {
                username: "org2auditor",
                email: "org2auditor@erp.local",
                password: "Auditor@123",
                role: "AUDITOR",
                organization: "Org2"
            }
        ];

        for (const account of accounts) {
            const passwordHash = await bcrypt.hash(account.password, 12);

            await User.findOrCreate({
                where: { username: account.username },
                defaults: {
                    username: account.username,
                    email: account.email,
                    passwordHash,
                    role: account.role,
                    organization: account.organization,
                    status: "ACTIVE"
                }
            });
        }

        console.log("RBAC seed completed successfully.");

        const users = await User.findAll({
            attributes: [
                "username",
                "role",
                "organization",
                "status"
            ],
            order: [["id", "ASC"]]
        });

        console.table(users.map(u => u.toJSON()));

        await sequelize.close();

    } catch (error) {
        console.error("RBAC seed failed:", error);
        process.exit(1);
    }
}

seed();
