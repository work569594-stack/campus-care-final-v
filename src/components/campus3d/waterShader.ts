import * as THREE from 'three';
import { CAMPUS_3D_TUNING } from './types';

export interface WaterShaderHandle {
  material: THREE.ShaderMaterial;
  update: (
    elapsedSec: number,
    skyHorizon: THREE.Color,
    skyZenith: THREE.Color,
    sunDir: THREE.Vector3,
    sunColor: THREE.Color,
    rainStrength: number,
  ) => void;
  dispose: () => void;
}

export function createReflectiveWaterMaterial(): WaterShaderHandle {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(CAMPUS_3D_TUNING.colors.waterDeep) },
      uShallowColor: { value: new THREE.Color(CAMPUS_3D_TUNING.colors.waterShallow) },
      uSkyHorizon: { value: new THREE.Color('#c8e1ef') },
      uSkyZenith: { value: new THREE.Color('#5a98c8') },
      uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.4) },
      uSunColor: { value: new THREE.Color('#fff5e4') },
      uRainAmp: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uRainAmp;

      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz * 2.2;
        float w1 = sin(p.x * 2.4 + uTime * 2.1) * cos(p.y * 2.1 - uTime * 1.7);
        float w2 = sin(p.x * 5.2 - uTime * 3.1 + p.y * 3.6) * (0.5 + uRainAmp * 0.8);
        vec3 n = normalize(vec3((w1 + w2) * 0.09, 1.0, (w1 - w2) * 0.09));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(dot(viewDir, n), 0.0, 1.0), 3.0);

        float centerMask = 1.0 - smoothstep(0.1, 0.5, length(vUv - 0.5));
        vec3 baseWater = mix(uDeepColor, uShallowColor, 0.35 + 0.45 * centerMask);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, 0.45);
        vec3 color = mix(baseWater, skyRefl, clamp(0.18 + fresnel * 0.65, 0.0, 0.85));

        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 64.0) * 0.65;
        color += uSunColor * spec;

        // Subtle fountain shimmer ring
        float rippleRing = smoothstep(0.04, 0.0, abs(fract(length(vUv - 0.5) * 3.0 - uTime * 0.6) - 0.5));
        color += vec3(0.75, 0.92, 1.0) * rippleRing * 0.14;

        gl_FragColor = vec4(color, 0.92);
      }
    `,
  });

  return {
    material,
    update: (elapsedSec, skyHorizon, skyZenith, sunDir, sunColor, rainStrength) => {
      material.uniforms.uTime.value = elapsedSec;
      material.uniforms.uSkyHorizon.value.copy(skyHorizon);
      material.uniforms.uSkyZenith.value.copy(skyZenith);
      material.uniforms.uSunDir.value.copy(sunDir);
      material.uniforms.uSunColor.value.copy(sunColor);
      material.uniforms.uRainAmp.value = rainStrength;
    },
    dispose: () => {
      material.dispose();
    },
  };
}
