# Ganache Persistence Startup Script
# This script starts Ganache with the funded backend account and persistent database.

npx ganache --port 7545 --networkId 5777 --chain.chainId 5777 --account "0xeefecec638b7becca2d374969ba0401a7d9c5a334a469145e179857a84d5b171,1000000000000000000000" --database.dbPath ./ganache_data