import { verifyMessage } from 'ethers';

// Recovers the signer's address from a signed message and compares it to the claimed address.
export function verifySignature(req, res) {
  const { message, signature, address } = req.body;

  let recovered;
  try {
    recovered = verifyMessage(message, signature);
  } catch {
    return res.status(400).json({ valid: false, error: 'Signature could not be verified' });
  }

  res.json({
    valid: recovered.toLowerCase() === address.toLowerCase(),
    recoveredAddress: recovered,
  });
}
