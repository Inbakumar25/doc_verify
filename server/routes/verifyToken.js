const jwt = require('jsonwebtoken');

module.exports = function (req, res, next) {
  // 1. Get token from header
  const token = req.header('auth-token');
  if (!token) return res.status(401).send('Access Denied');

  try {
    // 2. Verify token
    // IMPORTANT: Must match the secret key used in auth.js login route
    const verified = jwt.verify(token, "SECRET_KEY"); 
    
    // 3. Add user ID to the request object
    req.user = verified; 
    next();
  } catch (err) {
    res.status(400).send('Invalid Token');
  }
};