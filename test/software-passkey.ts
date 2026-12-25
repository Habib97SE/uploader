import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto"

import type { AuthenticationResponseJSON } from "@simplewebauthn/server"

import { insertPasskey } from "@/test/auth-harness"

const RP_ID = "localhost"
const ORIGIN = "http://localhost:3000"

/** Registers a real P-256 passkey and returns a function that signs with it. */
export async function createSoftwarePasskey(name = "Mac") {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  })
  const jwk = publicKey.export({ format: "jwk" })
  // CBOR map {1: 2, 3: -7, -1: 1, -2: x, -3: y}
  const coseKey = Buffer.concat([
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(jwk.x!, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(jwk.y!, "base64url"),
  ])
  const id = randomBytes(16).toString("base64url")
  await insertPasskey({ id, name, publicKey: coseKey.toString("base64url") })

  function approve(options: { challenge: string }): AuthenticationResponseJSON {
    const authenticatorData = Buffer.concat([
      createHash("sha256").update(RP_ID).digest(),
      Buffer.from([0x05]), // user present and verified
      Buffer.alloc(4),
    ])
    const clientData = Buffer.from(
      JSON.stringify({
        type: "webauthn.get",
        challenge: options.challenge,
        origin: ORIGIN,
        crossOrigin: false,
      })
    )
    const signature = sign(
      "sha256",
      Buffer.concat([
        authenticatorData,
        createHash("sha256").update(clientData).digest(),
      ]),
      privateKey
    )
    return {
      id,
      rawId: id,
      type: "public-key",
      clientExtensionResults: {},
      response: {
        authenticatorData: authenticatorData.toString("base64url"),
        clientDataJSON: clientData.toString("base64url"),
        signature: signature.toString("base64url"),
      },
    }
  }

  return { id, approve }
}
