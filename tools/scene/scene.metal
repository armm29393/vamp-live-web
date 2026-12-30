#include <metal_stdlib>
using namespace metal;

// The picture at the top of the website: a laptop on a flight case beside a dark stage, with a pair of sticks and in-ears.
// Metres; the case's top is y = 0, z comes towards the viewer. Shapes are distances (map), what they are made of is in stuff,
// the three lights in lamp and glow. draw.swift says where the camera stands.
struct U {
    float4 eye, r, u, f;      // the camera
    float4 scr;               // the middle of the display
    float2 mid; float fpx, focus;
    float aperture, scale; uint w, h;
    uint x0, y0, frame, pass; // pass 0: the display alone gives light, 1: the stage's own, 2: both
    float tilt, caseZ, pad0, pad1;
};

constant float PI = 3.14159265f;
enum { LAM = 0, ALU, DECK, KEY, GLASS, WOOD, SHELL, TIP, WIRE, RUBBER, PAD };

// ---- chance
static uint next(thread uint &s) { s = s * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
static float rnd(thread uint &s) { return float(next(s) >> 8) * (1.0f / 16777216.0f); }
static float hash(float3 p) { p = fract(p * 0.3183099f + 0.1f); p *= 17.0f; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
static float noise(float3 x) {
    float3 i = floor(x), f = fract(x); f = f * f * (3 - 2 * f);
    return mix(mix(mix(hash(i), hash(i + float3(1,0,0)), f.x), mix(hash(i + float3(0,1,0)), hash(i + float3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + float3(0,0,1)), hash(i + float3(1,0,1)), f.x), mix(hash(i + float3(0,1,1)), hash(i + float3(1,1,1)), f.x), f.y), f.z);
}

// ---- shapes
static float box(float3 p, float3 b) { float3 q = abs(p) - b; return length(max(q, 0.0f)) + min(max(q.x, max(q.y, q.z)), 0.0f); }
static float box2(float2 p, float2 b) { float2 q = abs(p) - b; return length(max(q, 0.0f)) + min(max(q.x, q.y), 0.0f); }
static float rbox2(float2 p, float2 b, float r) { return box2(p, b - r) - r; }
// a plate: a rounded rectangle in a and b, thick in c, its edges rounded by e
static float plate(float2 ab, float c, float2 half_, float corner, float thick, float e) {
    float2 w = float2(rbox2(ab, half_ - e, max(corner - e, 0.0001f)), abs(c) - (thick - e));
    return min(max(w.x, w.y), 0.0f) + length(max(w, 0.0f)) - e;
}
static float caps(float3 p, float3 a, float3 b, float r) { float3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0f, 1.0f)) - r; }
static float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0f) / k; return min(a, b) - h * h * k * 0.25f; }
static float ell(float3 p, float3 r) { float k0 = length(p / r), k1 = length(p / (r * r)); return k0 * (k0 - 1.0f) / k1; }

// widths of the keys, in units; every row is 15 wide
constant float ROWS[6][16] = {
    {1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0714f,1.0718f,0,0},
    {1,1,1,1,1,1,1,1,1,1,1,1,1,2,0,0},
    {1.5f,1,1,1,1,1,1,1,1,1,1,1,1,1.5f,0,0},
    {1.8f,1,1,1,1,1,1,1,1,1,1,1,2.2f,0,0,0},
    {2.3f,1,1,1,1,1,1,1,1,1,1,2.7f,0,0,0,0},
    {1,1,1,1.25f,5.25f,1.25f,1,1.08f,1.08f,1.09f,0,0,0,0,0,0},
};
constant float UNIT = 0.0184f;
static float keys(float3 p) {
    float z = (p.z + 0.0915f) / UNIT;
    int row = clamp(int(floor(z)), 0, 5);
    float x = p.x / UNIT + 7.5f, at = 0;
    int i = 0;
    for (; i < 15; i++) { float w = ROWS[row][i]; if (x < at + w || ROWS[row][i + 1] == 0) break; at += w; }
    float w = ROWS[row][i];
    float2 c = float2((at + w * 0.5f - 7.5f) * UNIT, (float(row) + 0.5f) * UNIT - 0.0915f);
    return plate(p.xz - c, p.y + 0.0006f, float2(w * UNIT * 0.5f - 0.00115f, UNIT * 0.5f - 0.00115f), 0.0016f, 0.0009f, 0.00035f);
}

// a drum stick from its butt a along d: 406 mm long, 14.6 mm thick, an oval tip
static float stick(float3 p, float3 a, float3 d, thread float &t) {
    float3 q = p - a; t = dot(q, d);
    float rad = length(q - d * t), L = 0.406f;
    float r = 0.0073f;
    r = mix(r, 0.0033f, smoothstep(0.300f, 0.398f, t) * 0.98f);
    float body = max((rad - r) * 0.97f, max(-t, t - 0.398f));
    // the butt is rounded off
    body = max(body, length(float2(rad, min(t - 0.0065f, 0.0f))) - 0.0076f);
    float tip = ell(float3(rad, t - (L - 0.0065f), 0), float3(0.0050f, 0.0072f, 0.0050f));
    return smin(body, tip, 0.0018f);
}

struct Scene { float3 a1, d1, a2, d2; };
constant float3 S1A = float3(-0.5830f, 0.0073f, 0.1120f), S1B = float3(-0.1900f, 0.0050f, 0.0680f);
constant float3 S2A = float3(-0.6350f, 0.0073f, 0.0680f), S2B = float3(-0.2440f, 0.0050f, 0.0070f);

// the wire of the in-ears, lying on the case
constant int NW = 33, NW1 = 17;
constant float3 WIREP[NW] = {
    float3(-0.1905f,0.0125f,-0.0300f), float3(-0.1850f,0.0180f,-0.0410f), float3(-0.1900f,0.0170f,-0.0540f), float3(-0.2040f,0.0110f,-0.0610f),
    float3(-0.2200f,0.0040f,-0.0600f), float3(-0.2380f,0.0013f,-0.0520f), float3(-0.2560f,0.0010f,-0.0390f), float3(-0.2760f,0.0010f,-0.0260f), float3(-0.2980f,0.0010f,-0.0190f),
    float3(-0.3200f,0.0010f,-0.0200f), float3(-0.3420f,0.0010f,-0.0290f), float3(-0.3700f,0.0010f,-0.0420f), float3(-0.4100f,0.0010f,-0.0500f), float3(-0.4600f,0.0010f,-0.0520f), float3(-0.5300f,0.0010f,-0.0470f), float3(-0.6200f,0.0010f,-0.0560f), float3(-0.7600f,0.0010f,-0.0800f),
    // the other ear
    float3(-0.2440f,0.0120f,-0.0165f), float3(-0.2370f,0.0175f,-0.0280f), float3(-0.2420f,0.0165f,-0.0420f), float3(-0.2560f,0.0110f,-0.0510f),
    float3(-0.2710f,0.0045f,-0.0530f), float3(-0.2860f,0.0012f,-0.0490f), float3(-0.3010f,0.0010f,-0.0420f), float3(-0.3180f,0.0010f,-0.0350f), float3(-0.3360f,0.0010f,-0.0320f), float3(-0.3520f,0.0010f,-0.0330f),
    float3(-0.3700f,0.0010f,-0.0415f), float3(-0.4100f,0.0010f,-0.0490f), float3(-0.4600f,0.0010f,-0.0510f), float3(-0.5300f,0.0010f,-0.0460f), float3(-0.6200f,0.0010f,-0.0550f), float3(-0.7600f,0.0010f,-0.0790f),
};
static float3 spline(float3 a, float3 b, float3 c, float3 d, float t) {
    return 0.5f * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
}
static float wires(float3 p) {
    float d = 1e3f;
    for (int e = 0; e < 2; e++) {
        int from = e ? NW1 : 0, to = e ? NW : NW1;
        for (int i = from; i < to - 1; i++) {
            float3 a = WIREP[max(i - 1, from)], b = WIREP[i], c = WIREP[i + 1], g = WIREP[min(i + 2, to - 1)];
            // far from this piece: no need to look closer
            float far_ = length(p - (b + c) * 0.5f) - length(c - b) * 0.75f;
            if (far_ > d + 0.004f) continue;
            float3 q = b;
            for (int k = 1; k <= 4; k++) { float3 n = spline(a, b, c, g, float(k) * 0.25f); d = min(d, caps(p, q, n, 0.00095f)); q = n; }
        }
    }
    return d;
}
// one ear: a shell lying on its side, a nozzle with a soft tip
static float2 ear(float3 p, float3 at, float turn) {
    float c = cos(turn), s = sin(turn);
    float3 q = p - at; q = float3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z);
    float b = length(q) - 0.026f;
    if (b > 0.008f) return float2(b, SHELL);
    float shell = smin(ell(q - float3(0, 0.0072f, 0), float3(0.0112f, 0.0072f, 0.0088f)), ell(q - float3(0.0055f, 0.0068f, -0.0050f), float3(0.0070f, 0.0064f, 0.0070f)), 0.006f);
    float neck = caps(q, float3(-0.0045f, 0.0075f, 0.0050f), float3(-0.0105f, 0.0082f, 0.0130f), 0.0028f);
    shell = smin(shell, neck, 0.004f);
    float3 ax = normalize(float3(-0.0060f, 0.0007f, 0.0080f)), t0 = q - float3(-0.0096f, 0.0081f, 0.0118f);
    float h = dot(t0, ax), rad = length(t0 - ax * h);
    // the tip is a dome, open at the back
    float dome = ell(float3(rad, h - 0.0012f, 0), float3(0.0062f, 0.0072f, 0.0062f));
    dome = max(dome, -(h + 0.0030f));
    dome = max(dome, -(length(float2(rad, h + 0.0040f)) - 0.0046f));
    dome = max(dome, -max(rad - 0.0018f, 0.0040f - h));
    return shell < dome ? float2(shell, SHELL) : float2(dome, TIP);
}

static float3 lidLocal(float3 p, constant U &u) {
    // x along the hinge, y up the lid, z out of the display
    float3 q = p - float3(0, 0.0145f, -0.1070f);
    return float3(q.x, dot(q, u.u.xyz), dot(q, -u.f.xyz));
}

static float2 map(float3 p, constant U &u) {
    float CZ = u.caseZ;
    float2 res = float2(box(p - float3(0, -0.20f, CZ - 0.23f), float3(3.0f, 0.20f, 0.23f)), LAM);
    // the metal edge along the front of the case, with its rivets
    float2 e = float2(p.z - CZ, p.y);
    if (box2(e + float2(0.013f, 0.013f), float2(0.018f, 0.018f)) < 0.01f) {
        float d = min(box2(e - float2(-0.0140f, 0.0007f), float2(0.0160f, 0.0004f)) - 0.0005f, box2(e - float2(0.0010f, -0.0150f), float2(0.0004f, 0.0160f)) - 0.0005f);
        d = smin(d, length(e - float2(-0.0012f, -0.0008f)) - 0.0034f, 0.0015f);
        float x = p.x - 0.085f * round(p.x / 0.085f);
        d = min(d, ell(float3(x, p.y - 0.0010f, p.z - CZ + 0.0190f), float3(0.0041f, 0.0017f, 0.0041f)));
        if (d < res.x) res = float2(d, ALU);
    } else {
        float d = box2(e + float2(0.013f, 0.013f), float2(0.018f, 0.018f));
        if (d < res.x) res.x = min(res.x, max(d, 0.004f));
    }
    // the laptop
    float bb = box(p - float3(0, 0.112f, -0.012f), float3(0.160f, 0.116f, 0.140f));
    if (bb > 0.012f) { if (bb < res.x) res = float2(bb, DECK); }
    else {
        float3 q = p - float3(0, 0.0080f, 0);
        float d = plate(q.xz, q.y, float2(0.156f, 0.1105f), 0.0125f, 0.0065f, 0.0021f);
        float top = p.y - 0.0145f;
        // where the keys lie, and the line round the pad
        d = max(d, -plate(p.xz - float2(0, -0.0363f), top, float2(0.1392f, 0.0562f), 0.0030f, 0.0013f, 0.0002f));
        float pad = abs(rbox2(p.xz - float2(0, 0.0640f), float2(0.0650f, 0.0375f), 0.0050f)) - 0.00022f;
        d = max(d, -max(pad, -top - 0.0006f));
        // the notch for a finger to open the lid
        d = max(d, -(length(float3(p.x * 0.24f, top * 1.7f, p.z - 0.1130f)) - 0.0058f));
        if (d < res.x) res = float2(d, DECK);
        if (p.y < 0.03f) { float k = keys(float3(p.x, p.y - 0.0139f, p.z)); if (k < res.x) res = float2(k, KEY); }
        float feet = plate(float2(abs(p.x) - 0.120f, abs(p.z) - 0.088f), p.y - 0.0008f, float2(0.0080f, 0.0080f), 0.0079f, 0.0012f, 0.0005f);
        if (feet < res.x) res = float2(feet, RUBBER);
        float3 l = lidLocal(p, u);
        float lid = plate(l.xy - float2(0, 0.1075f), l.z + 0.0022f, float2(0.156f, 0.1040f), 0.0115f, 0.0022f, 0.0011f);
        float glass = plate(l.xy - float2(0, 0.1075f), l.z + 0.0004f, float2(0.1548f, 0.1028f), 0.0105f, 0.0007f, 0.0002f);
        float hinge = max(length(l.yz - float2(0.0005f, -0.0030f)) - 0.0042f, abs(p.x) - 0.128f);
        if (hinge < res.x) res = float2(hinge, KEY);
        if (lid < res.x) res = float2(lid, DECK);
        if (glass < res.x) res = float2(glass, GLASS);
    }
    // the sticks
    float sb = box(p - float3(-0.412f, 0.006f, 0.060f), float3(0.236f, 0.011f, 0.066f));
    if (sb > 0.01f) { if (sb < res.x) res = float2(sb, WOOD); }
    else {
        float t;
        float a = stick(p, S1A, normalize(S1B - S1A), t), b = stick(p, S2A, normalize(S2B - S2A), t);
        float d = min(a, b);
        if (d < res.x) res = float2(d, WOOD);
    }
    // the in-ears
    float ib = box(p - float3(-0.470f, 0.010f, -0.084f), float3(0.306f, 0.014f, 0.064f));
    if (ib > 0.008f) { if (ib < res.x) res = float2(ib, WIRE); }
    else {
        float3 pi = p - float3(0.0060f, 0, -0.0420f);
        float2 e1 = ear(pi, float3(-0.1970f, 0, -0.0220f), 0.35f), e2 = ear(pi, float3(-0.2510f, 0, -0.0090f), -0.55f);
        float w = wires(pi);
        if (e1.x < res.x) res = e1;
        if (e2.x < res.x) res = e2;
        if (w < res.x) res = float2(w, WIRE);
    }
    return res;
}

static float3 normal(float3 p, constant U &u) {
    const float e = 0.00004f; const float2 k = float2(1, -1);
    return normalize(k.xyy * map(p + k.xyy * e, u).x + k.yyx * map(p + k.yyx * e, u).x + k.yxy * map(p + k.yxy * e, u).x + k.xxx * map(p + k.xxx * e, u).x);
}
struct Hit { float t; int m; };
static Hit march(float3 o, float3 d, float far_, constant U &u) {
    float t = 0.0f;
    for (int i = 0; i < 260; i++) {
        float2 h = map(o + d * t, u);
        if (h.x < 0.00003f + t * 0.00002f) return { t, int(h.y) };
        t += h.x * 0.96f;
        if (t > far_) break;
    }
    return { 1e9f, -1 };
}

// ---- what things are made of
struct Mat { float3 base; float metal, rough, f0; };
static Mat stuff(int m, float3 p, thread float3 &n, constant U &u) {
    switch (m) {
    case LAM: {
        float a = noise(p * 900.0f), b = noise(p * 900.0f + 40.0f), wear = noise(p * float3(26, 26, 26) + 7.0f);
        n = normalize(n + 0.10f * float3(a - 0.5f, 0, b - 0.5f));
        // years of loading out: long shallow scratches
        float s = smoothstep(0.93f, 0.99f, noise(float3(p.x * 40.0f + p.z * 30.0f, 3.0f, p.z * 900.0f - p.x * 260.0f)));
        return { float3(0.030f + 0.018f * wear + 0.05f * s), 0, mix(0.42f, 0.55f, wear), 0.04f };
    }
    case ALU: {
        float g = noise(float3(p.x * 30.0f, p.y * 3000.0f, p.z * 3000.0f));
        n = normalize(n + 0.10f * float3(0, (g - 0.5f), (noise(float3(p.x * 22.0f, p.y * 2600.0f + 9.0f, p.z * 2600.0f)) - 0.5f)));
        return { float3(0.80f, 0.80f, 0.79f) * (0.82f + 0.18f * noise(p * 60.0f)), 1, 0.30f + 0.12f * noise(p * 90.0f), 0 };
    }
    case DECK: return { float3(0.30f, 0.30f, 0.305f), 1, 0.40f, 0 };
    case KEY: return { float3(0.012f), 0, 0.46f, 0.04f };
    case GLASS: return { float3(0.002f), 0, 0.05f, 0.04f };
    case WOOD: {
        bool one = abs(dot(cross(normalize(S1B - S1A), float3(0, 1, 0)), p - S1A)) < 0.012f;
        float3 a = one ? S1A : S2A, d = normalize((one ? S1B : S2B) - a), q = p - a;
        float t = dot(q, d); float3 c = q - d * t;
        float g = noise(float3(c.x * 900.0f, c.y * 900.0f + (one ? 0.0f : 30.0f), c.z * 900.0f + t * 14.0f)), h = noise(float3(c.x * 260.0f, c.y * 260.0f, t * 9.0f + (one ? 5.0f : 0.0f)));
        float3 w = mix(float3(0.60f, 0.42f, 0.25f), float3(0.78f, 0.60f, 0.40f), 0.35f * g + 0.65f * h);
        // the shoulder has met many cymbals
        float hitm = smoothstep(0.55f, 0.80f, noise(float3(t * 420.0f, c.y * 500.0f, c.z * 500.0f + (one ? 2.0f : 8.0f)))) * smoothstep(0.270f, 0.315f, t) * (1 - smoothstep(0.365f, 0.385f, t));
        n = normalize(n + 0.5f * hitm * (float3(noise(p * 1500.0f), noise(p * 1500.0f + 5.0f), noise(p * 1500.0f + 9.0f)) - 0.5f));
        w = mix(w, w * float3(0.42f, 0.38f, 0.34f), hitm * 0.8f);
        return { w, 0, mix(0.34f, 0.7f, hitm), 0.04f };
    }
    case SHELL: return { float3(0.028f), 0, 0.09f, 0.05f };
    case TIP: return { float3(0.42f, 0.41f, 0.40f), 0, 0.50f, 0.04f };
    case WIRE: return { float3(0.30f, 0.29f, 0.28f), 0, 0.34f, 0.04f };
    case RUBBER: return { float3(0.02f), 0, 0.7f, 0.04f };
    }
    return { float3(0.1f), 0, 0.5f, 0.04f };
}

// ---- light and how it is thrown back
static void frame(float3 n, thread float3 &t, thread float3 &b) { float s = n.z >= 0 ? 1.0f : -1.0f, a = -1.0f / (s + n.z), c = n.x * n.y * a; t = float3(1 + s * n.x * n.x * a, s * c, -s * n.x); b = float3(c, s + n.y * n.y * a, -n.y); }
static float D_(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1) + 1; return a2 / (PI * d * d); }
static float G1(float nv, float a) { float a2 = a * a; return 2 * nv / (nv + sqrt(a2 + (1 - a2) * nv * nv)); }
static float3 F_(float3 f0, float c) { return f0 + (1 - f0) * pow(1 - c, 5.0f); }
static float specShare(Mat m, float nv) { float3 f = F_(mix(float3(m.f0), m.base, m.metal), nv); float s = max(f.x, max(f.y, f.z)), d = (1 - m.metal) * max(m.base.x, max(m.base.y, m.base.z)); return clamp(s / (s + d + 1e-4f), 0.15f, m.metal > 0.5f ? 1.0f : 0.92f); }
/** What of the light from l goes to v, times the cosine, and how likely l was to be picked. */
static float3 bsdf(Mat m, float3 n, float3 v, float3 l, thread float &pdf) {
    float nl = dot(n, l), nv = dot(n, v); pdf = 0;
    if (nl <= 0 || nv <= 0) return 0;
    float3 h = normalize(l + v); float nh = saturate(dot(n, h)), vh = saturate(dot(v, h)), a = max(m.rough * m.rough, 0.0012f);
    float3 f0 = mix(float3(m.f0), m.base, m.metal), F = F_(f0, vh);
    float D = D_(nh, a), g = G1(nv, a);
    float3 spec = F * D * g * G1(nl, a) / (4 * nv);
    float3 diff = (1 - m.metal) * (1 - F) * m.base * nl / PI;
    float ps = specShare(m, nv);
    pdf = ps * g * D / (4 * nv) + (1 - ps) * nl / PI;
    return spec + diff;
}
static float3 sampleB(Mat m, float3 n, float3 v, thread uint &s) {
    float3 t, b; frame(n, t, b);
    float u1 = rnd(s), u2 = rnd(s);
    if (rnd(s) < specShare(m, dot(n, v))) {
        float a = max(m.rough * m.rough, 0.0012f);
        float3 ve = float3(dot(v, t), dot(v, b), dot(v, n)), vh = normalize(float3(a * ve.x, a * ve.y, ve.z));
        float l2 = vh.x * vh.x + vh.y * vh.y; float3 T1 = l2 > 0 ? float3(-vh.y, vh.x, 0) / sqrt(l2) : float3(1, 0, 0), T2 = cross(vh, T1);
        float r = sqrt(u1), ph = 2 * PI * u2, t1 = r * cos(ph), t2 = r * sin(ph), sv = 0.5f * (1 + vh.z);
        t2 = (1 - sv) * sqrt(max(0.0f, 1 - t1 * t1)) + sv * t2;
        float3 nh = t1 * T1 + t2 * T2 + sqrt(max(0.0f, 1 - t1 * t1 - t2 * t2)) * vh, he = normalize(float3(a * nh.x, a * nh.y, max(0.0f, nh.z)));
        float3 h = t * he.x + b * he.y + n * he.z;
        return reflect(-v, h);
    }
    float r = sqrt(u1), ph = 2 * PI * u2;
    return t * (r * cos(ph)) + b * (r * sin(ph)) + n * sqrt(max(0.0f, 1 - u1));
}

struct Light { float3 c, x, y, n; float2 half_; };
static Light lamp(int k, constant U &u) {
    if (k == 0) return { u.scr.xyz, u.r.xyz, u.u.xyz, -u.f.xyz, float2(0.151f, 0.0944f) };
    if (k == 2) {
        float3 c = float3(1.10f, 0.75f, 1.30f), n = normalize(float3(0.0f, 0.02f, 0.10f) - c), x = normalize(cross(float3(0, 1, 0), n));
        return { c, x, cross(n, x), n, float2(0.50f, 0.35f) };
    }
    // far behind and above: what is left of the stage's own light
    float3 c = float3(-0.95f, 0.80f, -1.25f), n = normalize(float3(-0.05f, 0.02f, 0.05f) - c), x = normalize(cross(float3(0, 1, 0), n));
    return { c, x, cross(n, x), n, float2(0.65f, 0.22f) };
}
static float soft(float a, float b, float x) { return smoothstep(a - 0.012f, a + 0.012f, x) * (1 - smoothstep(b - 0.012f, b + 0.012f, x)); }
/** How bright the display is where: the section's name, the bars left, the row of beats, and the keys. */
static float shine(float s, float t) {
    float v = 0.05f;
    v = max(v, 0.60f * soft(0.02f, 0.66f, s) * soft(0.12f, 0.36f, t));
    v = max(v, 0.34f * soft(0.86f, 0.99f, s) * soft(0.12f, 0.36f, t));
    v = max(v, 0.40f * soft(0.01f, 0.82f, s) * soft(0.41f, 0.53f, t));
    v = max(v, 0.95f * soft(0.01f, 0.055f, s) * soft(0.41f, 0.53f, t));
    v = max(v, 0.26f * soft(0.83f, 0.99f, s) * soft(0.41f, 0.53f, t));
    v = max(v, 0.32f * soft(0.01f, 0.99f, s) * soft(0.60f, 0.62f, t));
    v = max(v, 0.13f * soft(0.01f, 0.99f, s) * soft(0.68f, 0.97f, t));
    return v;
}
static float3 glow(int k, float2 q, constant U &u) { return k == 0 ? float3(shine(q.x * 0.5f + 0.5f, 0.5f - q.y * 0.5f) * 9.0f) : k == 1 ? float3(2.6f) : float3(0.55f); }
static bool lit(int k, constant U &u) { return u.pass == 2 || int(u.pass) == min(k, 1); }

kernel void render(device float4 *sum [[buffer(0)]], constant U &u [[buffer(1)]], uint2 g [[thread_position_in_grid]]) {
    uint2 px = g + uint2(u.x0, u.y0);
    uint s = (px.x * 1973u + px.y * 9277u + u.frame * 26699u) | 1u; next(s); next(s);
    float2 at = (float2(px) + float2(rnd(s), rnd(s))) * u.scale - u.mid;
    float3 cam = float3(at.x / u.fpx, -at.y / u.fpx, 1);
    float ra = sqrt(rnd(s)) * u.aperture, ph = 2 * PI * rnd(s);
    float3 lens = u.r.xyz * (ra * cos(ph)) + u.u.xyz * (ra * sin(ph));
    float3 o = u.eye.xyz + lens, d = normalize((u.r.xyz * cam.x + u.u.xyz * cam.y + u.f.xyz) * u.focus - lens);
    float3 L = 0, T = 1; float before = 0;
    for (int b = 0; b < 5; b++) {
        Hit h = march(o, d, 4.0f, u);
        bool out_ = false;
        for (int k = 0; k < 3; k++) {
            Light l = lamp(k, u); float dn = dot(d, l.n);
            if (dn >= 0) continue;
            float t = dot(l.c - o, l.n) / dn; float3 q = o + d * t - l.c; float2 w = float2(dot(q, l.x), dot(q, l.y)) / l.half_;
            if (t > 1e-4f && t < h.t + (k == 0 ? 0.0012f : 0.0f) && all(abs(w) < 1)) {
                if (b > 0 && lit(k, u)) { float p = t * t / (-dn * 4 * l.half_.x * l.half_.y); L += T * glow(k, w, u) * (before * before / (before * before + p * p)); }
                // the page lays the app over the display itself
                out_ = b > 0 || k == 0;
                break;
            }
        }
        if (out_ || h.m < 0) break;
        float3 p = o + d * h.t, n = normal(p, u), v = -d, gn = n;
        Mat m = stuff(h.m, p, n, u);
        if (dot(n, v) < 0.02f) n = normalize(n + v * (0.02f - dot(n, v) + 0.001f));
        float3 off = p + gn * 0.00025f;
        for (int k = 0; k < 3; k++) if (lit(k, u)) {
            Light l = lamp(k, u); float2 w = float2(rnd(s), rnd(s)) * 2 - 1;
            float3 to = l.c + l.x * (w.x * l.half_.x) + l.y * (w.y * l.half_.y) + l.n * 0.0004f - off; float r = length(to); to /= r;
            float cl = -dot(to, l.n);
            if (cl <= 0 || dot(to, gn) <= 0) continue;
            float pb; float3 f = bsdf(m, n, v, to, pb);
            if (max(f.x, max(f.y, f.z)) < 1e-6f) continue;
            float pl = r * r / (cl * 4 * l.half_.x * l.half_.y);
            Hit sh = march(off, to, r - 0.0016f, u);
            if (sh.m < 0) L += T * f * glow(k, w, u) / pl * (pl * pl / (pl * pl + pb * pb));
        }
        float3 nd = sampleB(m, n, v, s); float pdf; float3 f = bsdf(m, n, v, nd, pdf);
        if (pdf < 1e-6f || dot(nd, gn) <= 0) break;
        T *= f / pdf; before = pdf;
        if (b > 1) { float q = min(0.95f, max(T.x, max(T.y, T.z))); if (rnd(s) > q) break; T /= q; }
        o = off; d = nd;
    }
    // a rare path that shines like a star is only noise
    L = min(L, float3(6.0f));
    if (any(isnan(L)) || any(isinf(L))) L = 0;
    sum[g.y * u.w + g.x] += float4(L, 1);
}
