
// ======================================================
// ERP BLOCKCHAIN — LEDGER AUDIT FRONTEND
// ======================================================

const $ = (id) => document.getElementById(id);


// ======================================================
// DASHBOARD STATISTICS
// ======================================================

async function loadDashboardStats() {

    try {

        const response =
            await fetch("/dashboard/stats");

        if (!response.ok) {
            throw new Error(
                "Dashboard statistics unavailable"
            );
        }

        const data =
            await response.json();

        if (!data.success) {
            throw new Error(
                data.error || "Statistics error"
            );
        }

        const stats =
            data.stats || {};


        if ($("totalTransactions")) {

            $("totalTransactions").textContent =
                stats.totalTransactions ?? 0;

        }


        if ($("approvedTransactions")) {

            $("approvedTransactions").textContent =
                stats.approved ?? 0;

        }


        if ($("pendingTransactions")) {

            $("pendingTransactions").textContent =
                stats.pending ?? 0;

        }


if ($("anchoredTransactions")) {

    $("anchoredTransactions").textContent =
        stats.blockchainAnchored ?? 0;

}

if ($("autoApproval")) {

    $("autoApproval").textContent =
        stats.autoApproval ?? 0;

}


if ($("managerApproval")) {

    $("managerApproval").textContent =
        stats.managerApprovalRequired ?? 0;

}


if ($("multiOrganizationApproval")) {

    $("multiOrganizationApproval").textContent =
        stats.multiOrganizationApprovalRequired ?? 0;

}


if ($("integrityVerified")) {

    $("integrityVerified").textContent =
        stats.integrityVerified ?? 0;

}


if ($("overviewAnchored")) {

    $("overviewAnchored").textContent =
        stats.blockchainAnchored ?? 0;

}
        if ($("approvalCount")) {

            $("approvalCount").textContent =
                `${stats.pending ?? 0} ITEMS`;

        }


    } catch (error) {

        console.error(
            "Stats error:",
            error
        );

    }

}


// ======================================================
// POLICY UI RESET
// ======================================================

function resetPolicy() {

    if ($("amountStatus")) {

        $("amountStatus").textContent =
            "waiting";

        $("amountStatus").className =
            "badge neutral";

    }


    if ($("approvalLevel")) {

        $("approvalLevel").textContent =
            "—";

    }


    if ($("policyOutcome")) {

        $("policyOutcome").textContent =
            "waiting";

        $("policyOutcome").className =
            "badge neutral";

    }


    if ($("policyName")) {

        $("policyName").textContent =
            "—";

    }

}


// ======================================================
// DYNAMIC POLICY UI
// ======================================================

function showPolicy(policy) {

    console.log(
        "POLICY RECEIVED:",
        policy
    );


    if (!policy) {

        resetPolicy();

        return;

    }


    const approved =
        policy.approved === true;


    const policyName =
        policy.policy ||
        "UNKNOWN";


    const requiredApproval =
        policy.requiredApproval ||
        "NONE";


    // ==========================================
    // POLICY NAME
    // ==========================================

    if ($("policyName")) {

        $("policyName").textContent =
            policyName;

    }


    // ==========================================
    // AMOUNT CHECK
    // ==========================================

    if ($("amountStatus")) {

        $("amountStatus").textContent =
            approved
                ? "within threshold"
                : "approval required";


        $("amountStatus").className =
            approved
                ? "badge success"
                : "badge warning";

    }


    // ==========================================
    // APPROVAL LEVEL
    // ==========================================

    if ($("approvalLevel")) {

        $("approvalLevel").textContent =
            approved
                ? "Automatic"
                : requiredApproval;

    }


    // ==========================================
    // POLICY OUTCOME
    // ==========================================

    if ($("policyOutcome")) {

        $("policyOutcome").textContent =
            approved
                ? "APPROVED"
                : "PENDING";


        $("policyOutcome").className =
            approved
                ? "badge success"
                : "badge warning";

    }

}


// ======================================================
// LOAD PENDING APPROVALS
// ======================================================

async function loadPendingApprovals() {

    try {

        const response =
            await fetch("/approval/pending", {
                headers: {
                    "Authorization":
                        "Bearer " +
                        (sessionStorage.getItem("erpToken") || "")
                }
            });


        if (!response.ok) {

            throw new Error(
                "Pending approvals unavailable"
            );

        }


        const data =
            await response.json();


        if (!data.success) {

            throw new Error(
                data.error ||
                "Pending approvals unavailable"
            );

        }


        const pending =
            data.pending || [];


        const list =
            $("approvalList");


        const count =
            $("approvalCount");


        if (!list || !count) {

            return;

        }


        // ==========================================
        // NO PENDING APPROVALS
        // ==========================================

        if (!pending.length) {

            list.innerHTML = `
                <div class="empty-state">
                    No pending transactions
                </div>
            `;


            count.textContent =
                "0 ITEMS";


            return;

        }


        // ==========================================
        // PENDING COUNT
        // ==========================================

        count.textContent =
            `${pending.length} ITEM${
                pending.length > 1 ? "S" : ""
            }`;


        // ==========================================
        // RENDER ALL PENDING TRANSACTIONS
        // ==========================================

        list.innerHTML =
            pending.map(item => {

                const transactionId =
                    item.transactionId;


                const roles =
                    item.requiredRoles ||
                    ["Manager"];


                const safeId =
                    transactionId.replace(
                        /[^a-zA-Z0-9_-]/g,
                        "_"
                    );


                return `

                    <div class="approval-item">

                        <div class="approval-info">

                            <strong>
                                ${escapeHtml(
                                    transactionId
                                )}
                            </strong>

                            <span>
                                Approval required:
                                ${escapeHtml(
                                    roles.join(" + ")
                                )}
                            </span>

                        </div>


                        <div class="approval-form">

                            <select
                                id="approvalRole_${safeId}"
                            >

                                ${roles.map(role => `

                                    <option
                                        value="${escapeAttr(role)}"
                                    >
                                        ${escapeHtml(role)}
                                    </option>

                                `).join("")}

                            </select>


                            <input
                                id="approvedBy_${safeId}"
                                placeholder="Approved by"
                            >


                            <button
                                type="button"
                                onclick="approveTransaction('${escapeJs(transactionId)}')"
                            >
                                Approve
                            </button>

                        </div>

                    </div>

                `;

            }).join("");


    } catch (error) {

        console.error(
            "Pending approvals error:",
            error
        );

    }

}


// ======================================================
// CREATE TRANSACTION
// ======================================================

async function createTransaction(event) {

    event.preventDefault();


    const transactionId =
        $("transactionId").value.trim();


    const supplier =
        $("supplier").value.trim();


    const amount =
        Number($("amount").value);


    if (!transactionId ||
        !supplier ||
        !amount) {

        showMessage(
            "Please enter Transaction ID, Supplier and Amount.",
            "error"
        );

        return;

    }


    resetPolicy();


    if ($("transactionMessage")) {

        $("transactionMessage").className =
            "message";


        $("transactionMessage").textContent =
            "Processing transaction...";

    }


    if ($("blockchainResponse")) {

        $("blockchainResponse").textContent =
            "Processing...\n\n" +
            "→ Policy Engine\n" +
            "→ PostgreSQL\n" +
            "→ Hyperledger Fabric";

    }


    try {

        const response =
            await fetch("/anchor", {

                method: "POST",

                headers: {
                    "Content-Type": "application/json",
                    "Authorization":
                        "Bearer " +
                        (sessionStorage.getItem("erpToken") || "")
                },

                body: JSON.stringify({

                    transactionId:
                        transactionId,

                    supplier:
                        supplier,

                    amount:
                        amount

                })

            });


        const result =
            await response.json();


        console.log(
            "ANCHOR RESPONSE:",
            result
        );


        if ($("blockchainResponse")) {

            $("blockchainResponse").textContent =
                JSON.stringify(
                    result,
                    null,
                    2
                );

        }


        // ==========================================
        // POLICY
        // ==========================================

        showPolicy(
            result.policy
        );


        // ==========================================
        // APPROVAL REQUIRED
        // ==========================================

        if (
            result.message ===
            "Approval Required"
        ) {

            showMessage(
                `Transaction ${transactionId} requires approval.`,
                "warning"
            );


            renderApprovalItem(
                transactionId,
                result.requiredRoles || []
            );


            await loadTimeline(
                transactionId
            );

        }


        // ==========================================
        // DIRECTLY ANCHORED
        // ==========================================

        else if (result.hash) {

            showMessage(
                `Transaction ${transactionId} anchored successfully.`,
                "success"
            );


            if ($("erpHash")) {

                $("erpHash").textContent =
                    result.hash;


                $("erpHash").dataset.txId =
                    transactionId;

            }


            const fabricHash =
                extractFabricHash(
                    result
                );


            if ($("fabricHash")) {

                $("fabricHash").textContent =
                    fabricHash ||
                    result.hash;

            }


            renderVerifyButton(
                transactionId,
                result.hash
            );


            await loadTimeline(
                transactionId
            );

        }


        // ==========================================
        // OTHER RESPONSE
        // ==========================================

        else {

            showMessage(
                "Transaction processed.",
                "success"
            );

        }


        await loadDashboardStats();

        await loadPendingApprovals();


    } catch (error) {

        console.error(
            "Create transaction error:",
            error
        );


        if ($("blockchainResponse")) {

            $("blockchainResponse").textContent =
                JSON.stringify({

                    error:
                        error.message

                }, null, 2);

        }


        showMessage(
            "Transaction failed: " +
            error.message,
            "error"
        );

    }

}


// ======================================================
// RENDER SINGLE APPROVAL ITEM
// ======================================================

function renderApprovalItem(
    transactionId,
    requiredRoles
) {

    const list =
        $("approvalList");


    if (!list) {
        return;
    }


    const roles =
        requiredRoles.length
            ? requiredRoles
            : ["Manager"];


    const safeId =
        transactionId.replace(
            /[^a-zA-Z0-9_-]/g,
            "_"
        );


    list.innerHTML = `

        <div class="approval-item">

            <div class="approval-info">

                <strong>
                    ${escapeHtml(transactionId)}
                </strong>

                <span>
                    Approval required:
                    ${escapeHtml(
                        roles.join(" + ")
                    )}
                </span>

            </div>


            <div class="approval-form">

                <select
                    id="approvalRole_${safeId}"
                >

                    ${roles.map(role => `

                        <option
                            value="${escapeAttr(role)}"
                        >
                            ${escapeHtml(role)}
                        </option>

                    `).join("")}

                </select>


                <input
                    id="approvedBy_${safeId}"
                    placeholder="Approved by"
                >


                <button
                    type="button"
                    onclick="approveTransaction('${escapeJs(transactionId)}')"
                >
                    Approve
                </button>

            </div>

        </div>

    `;

}


// ======================================================
// MESSAGE
// ======================================================

function showMessage(
    message,
    type
) {

    const box =
        $("transactionMessage");


    if (!box) {
        return;
    }


    box.className =
        `message ${type}`;


    box.textContent =
        message;

}


// ======================================================
// APPROVE TRANSACTION
// ======================================================

async function approveTransaction(
    transactionId
) {

    const safeId =
        transactionId.replace(
            /[^a-zA-Z0-9_-]/g,
            "_"
        );


    const roleElement =
        document.getElementById(
            `approvalRole_${safeId}`
        );


    const approvedByElement =
        document.getElementById(
            `approvedBy_${safeId}`
        );


    if (!roleElement ||
        !approvedByElement) {

        alert(
            "Approval fields not found."
        );

        return;

    }


    const role =
        roleElement.value;


    const approvedBy =
        approvedByElement.value.trim();


    if (!approvedBy) {

        alert(
            "Enter Approved By."
        );

        return;

    }


    try {

        const response =
            await fetch(
                "/approval/approve",
                {

                    method: "POST",

                    headers: {

                        "Content-Type":
                            "application/json",

                        "Authorization":
                            "Bearer " +
                            (sessionStorage.getItem("erpToken") || "")

                    },

                    body: JSON.stringify({

                        transactionId:
                            transactionId,

                        role:
                            role,

                        approvedBy:
                            approvedBy

                    })

                }
            );


        const result =
            await response.json();


        console.log(
            "APPROVAL RESPONSE:",
            result
        );


        if ($("blockchainResponse")) {

            $("blockchainResponse").textContent =
                JSON.stringify(
                    result,
                    null,
                    2
                );

        }


        if (!response.ok) {

            showMessage(
                result.message ||
                result.error ||
                "Approval failed.",
                "error"
            );

            return;

        }


        // ==========================================
        // ADDITIONAL APPROVAL REQUIRED
        // ==========================================

        if (
            result.message ===
            "Approval recorded. Additional approval required."
        ) {

            showMessage(
                `${role} approval recorded. Additional approval required.`,
                "warning"
            );


            const remainingRoles =
                result.remainingRoles || [];


            if (remainingRoles.length) {

                renderApprovalItem(
                    transactionId,
                    remainingRoles
                );

            } else {

                await loadPendingApprovals();

            }


            await loadDashboardStats();

            await loadTimeline(
                transactionId
            );


            return;

        }


        // ==========================================
        // ALL APPROVALS COMPLETED
        // ==========================================

        if (
            result.message ===
            "All approvals completed and transaction anchored successfully"
        ) {

            showMessage(
                `Transaction ${transactionId} fully approved and anchored.`,
                "success"
            );

        }


        // ==========================================
        // ALREADY APPROVED
        // ==========================================

        else if (
            result.message ===
            "Transaction already approved and anchored"
        ) {

            showMessage(
                `Transaction ${transactionId} is already approved and anchored.`,
                "success"
            );

        }


        // ==========================================
        // REFRESH UI
        // ==========================================

        await loadDashboardStats();

        await loadPendingApprovals();

        await loadTimeline(
            transactionId
        );


    } catch (error) {

        console.error(
            "Approval error:",
            error
        );


        showMessage(
            "Approval failed: " +
            error.message,
            "error"
        );

    }

}


// ======================================================
// VERIFY BUTTON
// ======================================================

function renderVerifyButton(
    transactionId,
    hash
) {

    const detail =
        document.querySelector(
            ".integrity-detail"
        );


    if (!detail) {
        return;
    }


    let button =
        document.getElementById(
            "verifyIntegrityButton"
        );


    if (!button) {

        button =
            document.createElement(
                "button"
            );


        button.id =
            "verifyIntegrityButton";


        button.type =
            "button";


        button.textContent =
            "Verify Integrity";


        detail.appendChild(
            button
        );

    }


    button.onclick =
        () =>
            verifyIntegrity(
                transactionId,
                hash
            );

}


// ======================================================
// INTEGRITY VERIFICATION
// ======================================================

async function verifyIntegrity(
    transactionId,
    hash
) {

    if ($("integritySeal")) {

        $("integritySeal").textContent =
            "VERIFYING";

        $("integritySeal").className =
            "seal";

    }


    if ($("hashMatch")) {

        $("hashMatch").textContent =
            "Checking...";

        $("hashMatch").className =
            "v";

    }


    try {

        const response =
            await fetch(
                "/anchor/verify",
                {

                    method: "POST",

                    headers: {

                        "Content-Type":
                            "application/json"

                    },

                    body: JSON.stringify({

                        transactionId:
                            transactionId

                    })

                }
            );


        const result =
            await response.json();


        console.log(
            "VERIFY RESPONSE:",
            result
        );


        if ($("blockchainResponse")) {

            $("blockchainResponse").textContent =
                JSON.stringify(
                    result,
                    null,
                    2
                );

        }


        if (
            result.erpHash &&
            $("erpHash")
        ) {

            $("erpHash").textContent =
                result.erpHash;

        }


        if ($("fabricHash")) {

            $("fabricHash").textContent =
                result.fabricHash ||
                result.erpHash ||
                hash;

        }

// ==========================================
// TAMPERING DETECTION
// ==========================================

if (result.tamperingDetected === true) {

    if ($("integritySeal")) {

        $("integritySeal").textContent =
            "TAMPERED";

        $("integritySeal").className =
            "seal invalid";

    }

    if ($("hashMatch")) {

        $("hashMatch").textContent =
            "MISMATCH";

        $("hashMatch").className =
            "v invalid";

    }

    showMessage(
        `Tampering detected for ${transactionId}. ERP data does not match the blockchain record.`,
        "error"
    );

    await loadDashboardStats();

    await loadTimeline(
        transactionId
    );

    return;

}


        const verified =
            result.integrity === true &&
            result.verification ===
                "VERIFIED";


        if (verified) {

            if ($("integritySeal")) {

                $("integritySeal").textContent =
                    "VERIFIED";

                $("integritySeal").className =
                    "seal verified";

            }


            if ($("hashMatch")) {

                $("hashMatch").textContent =
                    "MATCH";

                $("hashMatch").className =
                    "v verified";

            }


            showMessage(
                `Integrity verified successfully for ${transactionId}.`,
                "success"
            );

        }


        else {

            if ($("integritySeal")) {

                $("integritySeal").textContent =
                    "INVALID";

                $("integritySeal").className =
                    "seal invalid";

            }


            if ($("hashMatch")) {

                $("hashMatch").textContent =
                    "MISMATCH";

                $("hashMatch").className =
                    "v invalid";

            }


            showMessage(
                `Integrity verification failed for ${transactionId}.`,
                "error"
            );

        }


        await loadDashboardStats();

        await loadTimeline(
            transactionId
        );


    } catch (error) {

        console.error(
            "Verification error:",
            error
        );


        if ($("integritySeal")) {

            $("integritySeal").textContent =
                "ERROR";

            $("integritySeal").className =
                "seal invalid";

        }


        if ($("hashMatch")) {

            $("hashMatch").textContent =
                error.message;

            $("hashMatch").className =
                "v invalid";

        }

    }

}


// ======================================================
// EXTRACT FABRIC HASH
// ======================================================

function extractFabricHash(
    result
) {

    if (!result) {
        return null;
    }


    if (result.blockchain?.hash) {

        return result.blockchain.hash;

    }


    if (
        result.blockchain?.transactionHash
    ) {

        return result.blockchain.transactionHash;

    }


    if (
        result.blockchain?.data?.hash
    ) {

        return result.blockchain.data.hash;

    }


    return null;

}


// ======================================================
// TIMELINE
// ======================================================

async function loadTimeline(
    txId
) {

    if (!txId) {
        return;
    }


    try {

        const response =
            await fetch(
                `/timeline/${encodeURIComponent(txId)}`
            );


        if (!response.ok) {
            return;
        }


        const data =
            await response.json();


        const events =
            data.timeline || [];


        if (!events.length) {
            return;
        }


        renderTimeline(
            events
        );


    } catch (error) {

        console.error(
            "Timeline error:",
            error
        );

    }

}


// ======================================================
// RENDER TIMELINE
// ======================================================

function renderTimeline(
    events
) {

    const timeline =
        $("timeline");


    if (!timeline) {
        return;
    }


    timeline.innerHTML =
        events.map(
            (event, index) => {

                const step =
                    String(index + 1)
                        .padStart(2, "0");


                const eventName =
                    String(
                        event.event ||
                        "Audit Event"
                    );


                const status =
                    String(
                        event.status ||
                        "RECORDED"
                    ).toUpperCase();


                // ======================================
                // DETECT APPROVAL EVENT
                // ======================================

                const isApproval =
                    event.type === "approval" ||
                    eventName
                        .toLowerCase()
                        .includes("approved");


                // ======================================
                // COMPLETED STATUS
                // ======================================

                const completed =
                    status === "COMPLETED" ||
                    status === "APPROVED" ||
                    status === "VERIFIED";


                // ======================================
                // APPROVAL DISPLAY NAME
                // ======================================

                let displayEvent =
                    eventName;


                if (isApproval) {

                    const match =
                        eventName.match(
                            /^(.+?) approved by/i
                        );


                    if (match) {

                        displayEvent =
                            `${match[1]} Approval`;

                    }

                }


                // ======================================
                // VISUAL CLASS
                // ======================================

                let blockClass =
                    "block";


                if (isApproval) {

                    blockClass +=
                        " approval-step";

                }


                if (completed) {

                    blockClass +=
                        " completed-step";

                }


                // ======================================
                // TIMELINE BLOCK
                // ======================================

                return `

                    <div class="${blockClass}">

                        <div class="bid">
                            STEP ${step}
                        </div>


                        <div class="bhash">

                            ${isApproval
                                ? "✓ "
                                : ""
                            }

                            ${escapeHtml(
                                displayEvent
                            )}

                        </div>


                        <div class="bstatus">

                            ${completed
                                ? "✓ "
                                : ""
                            }

                            ${escapeHtml(
                                status
                            )}

                        </div>

                    </div>

                `;

            }
        ).join("");

}


// ======================================================
// HELPERS
// ======================================================

function escapeHtml(
    value
) {

    return String(value)
        .replace(
            /&/g,
            "&amp;"
        )
        .replace(
            /</g,
            "&lt;"
        )
        .replace(
            />/g,
            "&gt;"
        )
        .replace(
            /"/g,
            "&quot;"
        )
        .replace(
            /'/g,
            "&#039;"
        );

}


function escapeAttr(
    value
) {

    return String(value)
        .replace(
            /[^a-zA-Z0-9_-]/g,
            "_"
        );

}


function escapeJs(
    value
) {

    return String(value)
        .replace(
            /\\/g,
            "\\\\"
        )
        .replace(
            /'/g,
            "\\'"
        );

}


// ======================================================
// FORM EVENT
// ======================================================

document.addEventListener(
    "DOMContentLoaded",
    () => {

        const form =
            $("transactionForm");


        if (form) {

            form.addEventListener(
                "submit",
                createTransaction
            );

        }


        loadDashboardStats();

        const erpUser =
            JSON.parse(
                sessionStorage.getItem("erpUser") || "null"
            );

        const managerApprovalCenter =
            $("managerApprovalCenter");

        const isManager =
            erpUser &&
            erpUser.role === "MANAGER";

        if (managerApprovalCenter) {

            managerApprovalCenter.style.display =
                isManager ? "" : "none";

        }

        if (isManager) {

            loadPendingApprovals();

        }

    }
);


// ======================================================
// AUTO REFRESH
// ======================================================

setInterval(
    () => {

        loadDashboardStats();

        const erpUser =
            JSON.parse(
                sessionStorage.getItem("erpUser") || "null"
            );

        if (
            erpUser &&
            erpUser.role === "MANAGER"
        ) {

            loadPendingApprovals();

        }

    },
    5000
);

