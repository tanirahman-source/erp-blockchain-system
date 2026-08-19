const getContract = require("./fabric");


async function test(){

    const contract = await getContract();

    console.log("Connected to Fabric Network");

}


test();
