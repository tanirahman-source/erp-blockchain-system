const fs = require("fs");
const path = require("path");
const grpc = require("@grpc/grpc-js");
const crypto = require("crypto");

const {
    connect,
    hash,
    signers
} = require("@hyperledger/fabric-gateway");


const channelName = "mychannel";
const chaincodeName = "erpcc";


async function getContract() {

    const cryptoPath = path.resolve(
        process.env.HOME,
        "fabric-project/fabric-samples/test-network/organizations/peerOrganizations/org1.example.com"
    );


    // User certificate
    const signCertPath = path.resolve(
        cryptoPath,
        "users/Admin@org1.example.com/msp/signcerts"
    );

    const certFile = fs.readdirSync(signCertPath)[0];

    const certificate = fs.readFileSync(
        path.resolve(signCertPath, certFile)
    );


    // Private key
    const keyPath = path.resolve(
        cryptoPath,
        "users/Admin@org1.example.com/msp/keystore"
    );

    const keyFile = fs.readdirSync(keyPath)[0];

    const privateKeyPem = fs.readFileSync(
        path.resolve(keyPath, keyFile)
    );

    const privateKey = crypto.createPrivateKey(privateKeyPem);


    // Peer TLS certificate
    const tlsCertPath = path.resolve(
        cryptoPath,
        "peers/peer0.org1.example.com/tls/ca.crt"
    );

    const tlsRootCert = fs.readFileSync(tlsCertPath);


    // gRPC client
    const client = new grpc.Client(
        "localhost:7051",
        grpc.credentials.createSsl(tlsRootCert),
        {
            "grpc.ssl_target_name_override":
            "peer0.org1.example.com"
        }
    );


    // Fabric Gateway connection
    const gateway = connect({

        client,

        identity: {
            mspId: "Org1MSP",
            credentials: certificate
        },

        signer: signers.newPrivateKeySigner(privateKey),

        hash: hash.sha256

    });


    const network = gateway.getNetwork(channelName);

    const contract = network.getContract(chaincodeName);


    return contract;
}


module.exports = getContract;
