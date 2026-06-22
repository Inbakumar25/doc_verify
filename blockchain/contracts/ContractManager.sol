// SPDX-License-Identifier: MIT
pragma solidity ^0.8.0;

contract ContractManager {
    
    // Define the structure of a "Smart Document"
    struct Document {
        string ipfsHash;      // The unique ID of the file (or database ID)
        string fileHash;      // The cryptographic fingerprint (SHA-256)
        string owner;         // Who uploaded it
        uint256 timestamp;    // When it was uploaded
        bool isVerified;      // Is it approved?
    }

    // A mapping to store documents: (ID -> Document)
    mapping(string => Document) public documents;
    
    // Event to notify the frontend when a document is added
    event DocumentAdded(string ipfsHash, string owner, uint256 timestamp);

    // Function to add a new document
    function addDocument(string memory _ipfsHash, string memory _fileHash, string memory _owner) public {
        // Validation: Ensure this document doesn't already exist
        require(bytes(documents[_ipfsHash].ipfsHash).length == 0, "Document already exists");

        // Store the data on the blockchain
        documents[_ipfsHash] = Document({
            ipfsHash: _ipfsHash,
            fileHash: _fileHash,
            owner: _owner,
            timestamp: block.timestamp,
            isVerified: false
        });

        // Trigger the event
        emit DocumentAdded(_ipfsHash, _owner, block.timestamp);
    }

    // Function to verify/approve a document (Only Approver should do this)
    function verifyDocument(string memory _ipfsHash) public {
        require(bytes(documents[_ipfsHash].ipfsHash).length > 0, "Document not found");
        documents[_ipfsHash].isVerified = true;
    }
    
    // Function to get document details
    function getDocument(string memory _ipfsHash) public view returns (string memory, string memory, string memory, uint256, bool) {
        Document memory doc = documents[_ipfsHash];
        return (doc.ipfsHash, doc.fileHash, doc.owner, doc.timestamp, doc.isVerified);
    }
}