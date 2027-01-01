// Paynow posts status updates here. We confirm payments by polling, so just log and accept.
module.exports = (req, res) => { console.log('Paynow result update received'); res.statusCode = 200; res.end('OK'); };
