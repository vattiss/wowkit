// Data a player can copy and paste (an exported profile): CBOR, deflated, in Base64, after a prefix that names its kind and
// version ("GB1:"). Only the client's own functions, as the Cooldown Manager's layouts are kept. A string that is not one
// of ours, too long or damaged reads as nothing: nothing in it ever runs, it is only data.
import { attempt } from "./protected-call.utils";

/** Enum.CompressionMethod.Deflate */
const DEFLATE = 0;

/** The data as a string to share, after the prefix; undefined when the client cannot make one. */
export function buildShareString(prefix: string, value: unknown): string | undefined {
    return attempt(() => {
        const compressed = C_EncodingUtil.CompressString(C_EncodingUtil.SerializeCBOR(value), DEFLATE);
        const encoded = compressed !== undefined ? C_EncodingUtil.EncodeBase64(compressed) : undefined;
        return encoded !== undefined ? `${prefix}${encoded}` : undefined;
    });
}

/**
 * The data of a shared string, or undefined: not of this prefix, longer than `maxLength` (a paste of anything else), or
 * damaged. The spaces and line breaks a chat or a forum adds around it, or within it, are left out first.
 */
export function readShareString(prefix: string, text: string, maxLength: number): unknown {
    const [trimmed] = string.gsub(text, "%s", "");
    if (trimmed.length > maxLength || trimmed.substring(0, prefix.length) !== prefix) return undefined;
    const payload = trimmed.substring(prefix.length);
    if (payload === "") return undefined;
    return attempt(() => {
        const decoded = C_EncodingUtil.DecodeBase64(payload);
        const inflated = decoded !== undefined ? C_EncodingUtil.DecompressString(decoded, DEFLATE) : undefined;
        return inflated !== undefined ? (C_EncodingUtil.DeserializeCBOR(inflated) as unknown) : undefined;
    });
}
