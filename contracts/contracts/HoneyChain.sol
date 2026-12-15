// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title HoneyChain
 * @notice Decentralized honey traceability & smart beekeeping management contract.
 * @dev Enforces role-based permissions via OpenZeppelin AccessControl across Beekeepers,
 *      Quality Lab Inspectors, and Processors/Distributors, while exposing public
 *      read-only provenance verification for consumers.
 */
contract HoneyChain is AccessControl {
    bytes32 public constant BEEKEEPER_ROLE = keccak256("BEEKEEPER_ROLE");
    bytes32 public constant INSPECTOR_ROLE = keccak256("INSPECTOR_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");

    /// @notice Maximum allowed moisture percentage scaled x100 (2000 = 20.00%, Codex Alimentarius standard)
    uint256 public constant MAX_MOISTURE_CONTENT = 2000;

    /// @notice Maximum allowed HMF level in mg/kg scaled x100 (4000 = 40.00 mg/kg)
    uint256 public constant MAX_HMF_LEVEL = 4000;

    enum BatchStage {
        Harvested,
        LabTested,
        FiltrationAndBottling,
        Packaged,
        WarehouseStorage,
        RetailDispatched
    }

    struct HiveRecord {
        string hiveId;
        string apiaryLocation;
        string queenStatus;
        string healthNotes;
        uint256 timestamp;
        address beekeeper;
        bool exists;
    }

    struct HiveTelemetry {
        int256 temperatureC_x100;
        uint256 humidityPct_x100;
        uint256 weightKg_x100;
        uint256 activityIndex;
        string queenStatus;
        string healthNotes;
        uint256 timestamp;
    }

    struct HoneyBatch {
        string batchId;
        string hiveId;
        address beekeeper;
        string floralSource;
        uint256 harvestDate;
        uint256 quantityKg;
        string ipfsOrDataHash;
        BatchStage currentStage;
        bool isAdulterationFlagged;
        bool exists;
    }

    struct QualityReport {
        address inspector;
        uint256 moistureContent;
        uint256 hmfLevel;
        bool purityVerified;
        string certHash;
        uint256 timestamp;
        bool exists;
    }

    struct SupplyEvent {
        address actor;
        string role;
        BatchStage stage;
        string location;
        string notes;
        uint256 timestamp;
    }

    mapping(string => HiveRecord) private hives;
    mapping(string => HiveTelemetry[]) private hiveTelemetryHistory;
    mapping(string => HoneyBatch) private batches;
    mapping(string => QualityReport) private qualityReports;
    mapping(string => SupplyEvent[]) private batchSupplyEvents;

    string[] private hiveIds;
    string[] private batchIds;

    // -------------------------------------------------------------------------
    // Indexed Events
    // -------------------------------------------------------------------------

    event RoleAssigned(
        bytes32 indexed role,
        address indexed account,
        address indexed admin,
        uint256 timestamp
    );

    event HiveRegistered(
        bytes32 indexed hiveIdHash,
        string hiveId,
        address indexed beekeeper,
        string apiaryLocation,
        uint256 timestamp
    );

    event HiveTelemetryLogged(
        bytes32 indexed hiveIdHash,
        string hiveId,
        address indexed beekeeper,
        int256 temperatureC_x100,
        uint256 humidityPct_x100,
        uint256 weightKg_x100,
        uint256 activityIndex,
        uint256 timestamp
    );

    event HoneyBatchCreated(
        bytes32 indexed batchIdHash,
        string batchId,
        string hiveId,
        address indexed beekeeper,
        string floralSource,
        uint256 quantityKg,
        string ipfsOrDataHash,
        uint256 timestamp
    );

    event QualityReportSubmitted(
        bytes32 indexed batchIdHash,
        string batchId,
        address indexed inspector,
        uint256 moistureContent,
        uint256 hmfLevel,
        bool purityVerified,
        bool flagged,
        string certHash,
        uint256 timestamp
    );

    event BatchFlaggedForAdulteration(
        bytes32 indexed batchIdHash,
        string batchId,
        address indexed inspector,
        string reason,
        uint256 timestamp
    );

    event SupplyChainStepRecorded(
        bytes32 indexed batchIdHash,
        string batchId,
        address indexed actor,
        BatchStage stage,
        string location,
        string notes,
        uint256 timestamp
    );

    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------

    error InvalidAddress();
    error InvalidRole(bytes32 role);
    error EmptyField(string fieldName);
    error HiveAlreadyExists(string hiveId);
    error HiveNotFound(string hiveId);
    error UnauthorizedHiveOperator(string hiveId, address caller);
    error BatchAlreadyExists(string batchId);
    error BatchNotFound(string batchId);
    error InvalidQuantity();
    error QualityReportAlreadySubmitted(string batchId);
    error BatchNotLabTested(string batchId);
    error BatchIsFlagged(string batchId);
    error InvalidStageTransition(BatchStage currentStage, BatchStage requestedStage);

    constructor(address admin) {
        if (admin == address(0)) revert InvalidAddress();
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
    }

    // -------------------------------------------------------------------------
    // Role Management
    // -------------------------------------------------------------------------

    /**
     * @notice Assigns one of the Honey Chain operational roles to an account.
     */
    function assignRole(bytes32 role, address account) external onlyRole(DEFAULT_ADMIN_ROLE) {
        if (account == address(0)) revert InvalidAddress();
        if (
            role != BEEKEEPER_ROLE &&
            role != INSPECTOR_ROLE &&
            role != DISTRIBUTOR_ROLE &&
            role != DEFAULT_ADMIN_ROLE
        ) {
            revert InvalidRole(role);
        }

        _grantRole(role, account);
        emit RoleAssigned(role, account, msg.sender, block.timestamp);
    }

    // -------------------------------------------------------------------------
    // Apiary & Smart Hive Operations (Beekeeper)
    // -------------------------------------------------------------------------

    /**
     * @notice Registers a new beehive on-chain under the calling Beekeeper.
     */
    function registerHive(
        string calldata hiveId,
        string calldata apiaryLocation,
        string calldata queenStatus,
        string calldata healthNotes
    ) external onlyRole(BEEKEEPER_ROLE) {
        if (bytes(hiveId).length == 0) revert EmptyField("hiveId");
        if (bytes(apiaryLocation).length == 0) revert EmptyField("apiaryLocation");
        if (bytes(queenStatus).length == 0) revert EmptyField("queenStatus");
        if (hives[hiveId].exists) revert HiveAlreadyExists(hiveId);

        hives[hiveId] = HiveRecord({
            hiveId: hiveId,
            apiaryLocation: apiaryLocation,
            queenStatus: queenStatus,
            healthNotes: healthNotes,
            timestamp: block.timestamp,
            beekeeper: msg.sender,
            exists: true
        });
        hiveIds.push(hiveId);

        emit HiveRegistered(
            keccak256(bytes(hiveId)),
            hiveId,
            msg.sender,
            apiaryLocation,
            block.timestamp
        );
    }

    /**
     * @notice Logs smart-hive telemetry & colony health updates onto the blockchain.
     */
    function logHiveTelemetry(
        string calldata hiveId,
        string calldata queenStatus,
        string calldata healthNotes,
        int256 temperatureC_x100,
        uint256 humidityPct_x100,
        uint256 weightKg_x100,
        uint256 activityIndex
    ) external onlyRole(BEEKEEPER_ROLE) {
        HiveRecord storage hive = hives[hiveId];
        if (!hive.exists) revert HiveNotFound(hiveId);
        if (hive.beekeeper != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert UnauthorizedHiveOperator(hiveId, msg.sender);
        }
        if (bytes(queenStatus).length == 0) revert EmptyField("queenStatus");

        hive.queenStatus = queenStatus;
        hive.healthNotes = healthNotes;
        hive.timestamp = block.timestamp;

        hiveTelemetryHistory[hiveId].push(
            HiveTelemetry({
                temperatureC_x100: temperatureC_x100,
                humidityPct_x100: humidityPct_x100,
                weightKg_x100: weightKg_x100,
                activityIndex: activityIndex,
                queenStatus: queenStatus,
                healthNotes: healthNotes,
                timestamp: block.timestamp
            })
        );

        emit HiveTelemetryLogged(
            keccak256(bytes(hiveId)),
            hiveId,
            msg.sender,
            temperatureC_x100,
            humidityPct_x100,
            weightKg_x100,
            activityIndex,
            block.timestamp
        );
    }

    /**
     * @notice Mints a new raw honey batch linked to an existing hive and off-chain data hash.
     */
    function createHoneyBatch(
        string calldata batchId,
        string calldata hiveId,
        string calldata floralSource,
        uint256 harvestDate,
        uint256 quantityKg,
        string calldata ipfsOrDataHash
    ) external onlyRole(BEEKEEPER_ROLE) {
        if (bytes(batchId).length == 0) revert EmptyField("batchId");
        if (bytes(floralSource).length == 0) revert EmptyField("floralSource");
        if (bytes(ipfsOrDataHash).length == 0) revert EmptyField("ipfsOrDataHash");
        if (quantityKg == 0) revert InvalidQuantity();

        HiveRecord storage hive = hives[hiveId];
        if (!hive.exists) revert HiveNotFound(hiveId);
        if (hive.beekeeper != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert UnauthorizedHiveOperator(hiveId, msg.sender);
        }
        if (batches[batchId].exists) revert BatchAlreadyExists(batchId);

        uint256 effectiveHarvestDate = harvestDate == 0 ? block.timestamp : harvestDate;

        batches[batchId] = HoneyBatch({
            batchId: batchId,
            hiveId: hiveId,
            beekeeper: msg.sender,
            floralSource: floralSource,
            harvestDate: effectiveHarvestDate,
            quantityKg: quantityKg,
            ipfsOrDataHash: ipfsOrDataHash,
            currentStage: BatchStage.Harvested,
            isAdulterationFlagged: false,
            exists: true
        });
        batchIds.push(batchId);

        batchSupplyEvents[batchId].push(
            SupplyEvent({
                actor: msg.sender,
                role: "BEEKEEPER",
                stage: BatchStage.Harvested,
                location: hive.apiaryLocation,
                notes: string(abi.encodePacked("Harvested ", floralSource, " honey from ", hiveId)),
                timestamp: block.timestamp
            })
        );

        emit HoneyBatchCreated(
            keccak256(bytes(batchId)),
            batchId,
            hiveId,
            msg.sender,
            floralSource,
            quantityKg,
            ipfsOrDataHash,
            block.timestamp
        );
    }

    // -------------------------------------------------------------------------
    // Quality Assurance Lab Operations (Inspector)
    // -------------------------------------------------------------------------

    /**
     * @notice Submits laboratory purity metrics and cryptographic certificate hash.
     * @dev Automatically flags batches exceeding moisture (>20.00%) or HMF (>40.00 mg/kg) thresholds.
     */
    function submitQualityReport(
        string calldata batchId,
        uint256 moistureContent,
        uint256 hmfLevel,
        bool purityVerified,
        string calldata certHash
    ) external onlyRole(INSPECTOR_ROLE) {
        HoneyBatch storage batch = batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        if (qualityReports[batchId].exists) revert QualityReportAlreadySubmitted(batchId);
        if (bytes(certHash).length == 0) revert EmptyField("certHash");

        bool moistureExceeded = moistureContent > MAX_MOISTURE_CONTENT;
        bool hmfExceeded = hmfLevel > MAX_HMF_LEVEL;
        bool flagged = moistureExceeded || hmfExceeded || !purityVerified;
        bool effectivePurity = !flagged;

        qualityReports[batchId] = QualityReport({
            inspector: msg.sender,
            moistureContent: moistureContent,
            hmfLevel: hmfLevel,
            purityVerified: effectivePurity,
            certHash: certHash,
            timestamp: block.timestamp,
            exists: true
        });

        batch.currentStage = BatchStage.LabTested;
        batch.isAdulterationFlagged = flagged;

        string memory reason = "";
        if (moistureExceeded && hmfExceeded) {
            reason = "Moisture > 20% and HMF > 40 mg/kg";
        } else if (moistureExceeded) {
            reason = "Moisture content exceeded 20.00% threshold";
        } else if (hmfExceeded) {
            reason = "HMF level exceeded 40.00 mg/kg threshold";
        } else if (!purityVerified) {
            reason = "Inspector rejected purity / pollen authenticity";
        }

        batchSupplyEvents[batchId].push(
            SupplyEvent({
                actor: msg.sender,
                role: "QUALITY_INSPECTOR",
                stage: BatchStage.LabTested,
                location: "Certified Honey Quality Lab",
                notes: effectivePurity
                    ? "Lab purity & pollen verification PASSED"
                    : string(abi.encodePacked("FLAGGED ADULTERATION: ", reason)),
                timestamp: block.timestamp
            })
        );

        emit QualityReportSubmitted(
            keccak256(bytes(batchId)),
            batchId,
            msg.sender,
            moistureContent,
            hmfLevel,
            effectivePurity,
            flagged,
            certHash,
            block.timestamp
        );

        if (flagged) {
            emit BatchFlaggedForAdulteration(
                keccak256(bytes(batchId)),
                batchId,
                msg.sender,
                reason,
                block.timestamp
            );
        }
    }

    // -------------------------------------------------------------------------
    // Processing & Supply Chain Custody (Processor / Distributor)
    // -------------------------------------------------------------------------

    /**
     * @notice Logs a post-lab processing, packaging, storage, or dispatch custody transfer.
     */
    function recordSupplyChainStep(
        string calldata batchId,
        BatchStage stage,
        string calldata location,
        string calldata notes
    ) external onlyRole(DISTRIBUTOR_ROLE) {
        HoneyBatch storage batch = batches[batchId];
        if (!batch.exists) revert BatchNotFound(batchId);
        if (!qualityReports[batchId].exists) revert BatchNotLabTested(batchId);
        if (batch.isAdulterationFlagged) revert BatchIsFlagged(batchId);
        if (bytes(location).length == 0) revert EmptyField("location");

        if (
            uint8(stage) < uint8(BatchStage.FiltrationAndBottling) ||
            uint8(stage) <= uint8(batch.currentStage)
        ) {
            revert InvalidStageTransition(batch.currentStage, stage);
        }

        batch.currentStage = stage;

        batchSupplyEvents[batchId].push(
            SupplyEvent({
                actor: msg.sender,
                role: "PROCESSOR_DISTRIBUTOR",
                stage: stage,
                location: location,
                notes: notes,
                timestamp: block.timestamp
            })
        );

        emit SupplyChainStepRecorded(
            keccak256(bytes(batchId)),
            batchId,
            msg.sender,
            stage,
            location,
            notes,
            block.timestamp
        );
    }

    // -------------------------------------------------------------------------
    // Public Consumer & Dashboard Read Views (No Wallet Required)
    // -------------------------------------------------------------------------

    /**
     * @notice Returns complete tamper-proof provenance history for a honey batch.
     */
    function getBatchFullHistory(string calldata batchId)
        external
        view
        returns (
            HoneyBatch memory batch,
            HiveRecord memory hive,
            QualityReport memory qualityReport,
            bool hasQualityReport,
            SupplyEvent[] memory supplyHistory
        )
    {
        if (!batches[batchId].exists) revert BatchNotFound(batchId);

        batch = batches[batchId];
        hive = hives[batch.hiveId];
        qualityReport = qualityReports[batchId];
        hasQualityReport = qualityReport.exists;
        supplyHistory = batchSupplyEvents[batchId];
    }

    function getHive(string calldata hiveId) external view returns (HiveRecord memory) {
        if (!hives[hiveId].exists) revert HiveNotFound(hiveId);
        return hives[hiveId];
    }

    function getHiveTelemetryHistory(string calldata hiveId)
        external
        view
        returns (HiveTelemetry[] memory)
    {
        if (!hives[hiveId].exists) revert HiveNotFound(hiveId);
        return hiveTelemetryHistory[hiveId];
    }

    function getAllHiveIds() external view returns (string[] memory) {
        return hiveIds;
    }

    function getAllBatchIds() external view returns (string[] memory) {
        return batchIds;
    }

    function getTotalHives() external view returns (uint256) {
        return hiveIds.length;
    }

    function getTotalBatches() external view returns (uint256) {
        return batchIds.length;
    }
}
