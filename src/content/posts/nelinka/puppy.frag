#version 300 es

precision highp float;
precision highp int;

struct Leg {
    vec4 ab;
    vec4 cd;
    vec4 axes;
};
struct Pose {
    vec4 body;
    vec4 ear;
    Leg legs[4];
};
struct Palette {
    Pose poses[34];
    vec4 strips[21];
};
layout(std140) uniform Palette_block_0Fragment { Palette _group_2_binding_0_fs; };

uniform highp sampler2D _group_1_binding_0_fs;

layout(std140) uniform type_block_1Fragment { vec4 _group_0_binding_0_fs; };

smooth in vec2 _vs2fs_location0;
layout(location = 0) out vec4 _fs2p_location0;

vec2 unrotate(vec2 p, vec2 axis) {
    return vec2(dot(p, axis), dot(p, vec2(-(axis.y), axis.x)));
}

vec4 cutout(vec2 p_1, float row) {
    bool local = false;
    vec2 uv_2 = ((p_1 + vec2(0.0, row)) / vec2(456.0, 884.0));
    vec4 color_1 = textureLod(_group_1_binding_0_fs, vec2(uv_2), 0.0);
    if (all(greaterThanEqual(p_1, vec2(0.0)))) {
        local = all(lessThan(p_1, vec2(456.0, 228.0)));
    } else {
        local = false;
    }
    bool _e27 = local;
    return (_e27 ? color_1 : vec4(0.0));
}

vec4 over(vec4 bg, vec4 fg) {
    return (fg + (bg * (1.0 - fg.w)));
}

float segment(vec2 p_2, vec2 a, vec2 b, float r, float s) {
    vec2 axis_1 = (b - a);
    float t = clamp((dot((p_2 - a), axis_1) / dot(axis_1, axis_1)), 0.0, 1.0);
    return (distance(p_2, (a + (t * axis_1))) - mix(r, s, t));
}

float smoothJoin(float a_1, float b_1) {
    float h = max(0.0, (1.0 - (abs((a_1 - b_1)) / 14.0)));
    return (min(a_1, b_1) - ((3.5 * h) * h));
}

vec3 fur(bool front, float depth, float u) {
    uint i = 0u;
    uint start = (front ? 11u : 0u);
    float _e10 = _group_2_binding_0_fs.strips[start].x;
    float v = mix(_e10, 416.0, depth);
    i = (start + 1u);
    bool loop_init = true;
    while(true) {
        if (!loop_init) {
            uint _e29 = i;
            i = (_e29 + 1u);
        }
        loop_init = false;
        uint _e16 = i;
        if ((_e16 < (front ? 20u : 10u))) {
        } else {
            break;
        }
        {
            uint _e23 = i;
            float _e26 = _group_2_binding_0_fs.strips[_e23].x;
            if ((_e26 >= v)) {
                break;
            }
        }
    }
    uint _e33 = i;
    vec4 a_2 = _group_2_binding_0_fs.strips[(_e33 - 1u)];
    uint _e40 = i;
    vec4 b_2 = _group_2_binding_0_fs.strips[_e40];
    vec2 lr = mix(a_2.yz, b_2.yz, ((v - a_2.x) / (b_2.x - a_2.x)));
    ivec2 px = ivec2(roundEven(vec2(mix(lr.x, lr.y, u), v)));
    vec4 _e64 = texelFetch(_group_1_binding_0_fs, (px + ivec2(0, 456)), 0);
    return _e64.xyz;
}

vec4 limb(vec4 bg_1, vec2 p_3, Leg leg, bool front_1, bool farSide) {
    bool local_1 = false;
    bool local_2 = false;
    bool local_3 = false;
    bool local_4 = false;
    float alpha = 0.0;
    bool local_5 = false;
    vec2 a_3 = leg.ab.xy;
    vec2 b_3 = leg.ab.zw;
    vec2 c = leg.cd.xy;
    vec2 d = leg.cd.zw;
    vec2 toe = leg.axes.xy;
    vec2 r_1 = (front_1 ? vec2(22.0, 16.0) : vec2(31.0, 19.0));
    float _e24 = segment(p_3, a_3, b_3, r_1.x, r_1.y);
    float _e27 = segment(p_3, b_3, c, r_1.y, 13.0);
    float _e30 = segment(p_3, c, d, 13.0, 11.0);
    float _e36 = segment(p_3, d, (d + (toe * 13.0)), 13.0, 11.0);
    float _e37 = smoothJoin(_e24, _e27);
    float _e38 = smoothJoin(_e37, _e30);
    float dist = min(_e38, _e36);
    if ((dist > 2.5)) {
        return bg_1;
    }
    float depth_1 = max(0.0, (1.0 - ((distance(p_3, d) + 4.0) / 92.0)));
    float u_1 = clamp((0.5 + (dot((p_3 - a_3), vec2(leg.axes.w, -(leg.axes.z))) / 74.0)), 0.0, 1.0);
    vec3 _e66 = fur(front_1, depth_1, u_1);
    vec3 hair = (_e66 * (farSide ? 0.84 : 1.0));
    vec2 _e72 = unrotate((p_3 - d), toe);
    float dy = (_e72.y - 10.0);
    if ((_e72.y >= 3.0)) {
        local_1 = (_e72.y < 14.0);
    } else {
        local_1 = false;
    }
    bool _e85 = local_1;
    if (_e85) {
        local_2 = (_e72.x > 0.0);
    } else {
        local_2 = false;
    }
    bool _e92 = local_2;
    if (_e92) {
        if (!((abs(((_e72.x - 5.0) + ((dy * dy) * 0.08))) < 1.2))) {
            local_4 = (abs(((_e72.x - 14.0) + (((dy + 1.0) * (dy + 1.0)) * 0.07))) < 1.2);
        } else {
            local_4 = true;
        }
        bool _e123 = local_4;
        local_3 = _e123;
    } else {
        local_3 = false;
    }
    bool toeLine = local_3;
    float ink = (toeLine ? 1.0 : clamp((dist + 2.5), 0.0, 1.0));
    vec3 color_2 = mix(hair, vec3(0.101960786, 0.047058824, 0.023529412), ink);
    alpha = clamp((2.5 - dist), 0.0, 1.0);
    if (!(farSide)) {
        local_5 = (bg_1.w > 0.96);
    } else {
        local_5 = false;
    }
    bool _e151 = local_5;
    if (_e151) {
        float _e152 = alpha;
        alpha = (_e152 * clamp((((p_3.y - a_3.y) + 13.0) / 24.0), 0.0, 1.0));
    }
    float _e164 = alpha;
    float _e166 = alpha;
    vec4 _e168 = over(bg_1, vec4((color_2 * _e164), _e166));
    return _e168;
}

vec4 puppy(vec2 uv_1, uint index) {
    vec4 color = vec4(0.0);
    Pose pose = _group_2_binding_0_fs.poses[index];
    vec2 point = (uv_1 * vec2(456.0, 228.0));
    vec2 p_4 = (point - vec2(0.5));
    vec2 shoulder = vec2(249.0, 130.0);
    vec2 _e22 = unrotate(((point - shoulder) - pose.body.xy), pose.body.zw);
    vec2 body = (shoulder + _e22);
    vec2 pivot = vec2(297.0, 58.0);
    vec2 _e30 = unrotate((body - pivot), pose.ear.xy);
    vec2 ear = (pivot + _e30);
    vec4 _e38 = limb(vec4(0.0), p_4, pose.legs[2], false, true);
    color = _e38;
    vec4 _e40 = color;
    vec4 _e45 = limb(_e40, p_4, pose.legs[3], true, true);
    color = _e45;
    vec4 _e46 = color;
    vec4 _e48 = cutout(body, 0.0);
    vec4 _e49 = over(_e46, _e48);
    color = _e49;
    vec4 _e50 = color;
    vec4 _e52 = cutout(ear, 228.0);
    vec4 _e53 = over(_e50, _e52);
    color = _e53;
    vec4 _e54 = color;
    vec4 _e59 = limb(_e54, p_4, pose.legs[0], false, false);
    color = _e59;
    vec4 _e60 = color;
    vec4 _e65 = limb(_e60, p_4, pose.legs[1], true, false);
    color = _e65;
    vec4 _e66 = color;
    float _e69 = color.w;
    float _e75 = color.w;
    return vec4((_e66.xyz / vec3(max(_e69, 1e-5))), _e75);
}

void main() {
    vec2 uv = _vs2fs_location0;
    float _e3 = _group_0_binding_0_fs.x;
    vec4 _e5 = puppy(uv, uint(_e3));
    _fs2p_location0 = _e5;
    return;
}
