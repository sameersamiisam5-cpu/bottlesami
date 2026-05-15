import { Canvas, useFrame } from "@react-three/fiber";
import { useGLTF, OrbitControls, Environment, Float, ContactShadows, ScrollControls, useScroll, Text, Center } from "@react-three/drei";
import { Suspense, useRef, useEffect } from "react";
import * as THREE from "three";
import gsap from "gsap";

function Annotation({ 
  position, 
  title, 
  description, 
  direction = 1, // 1 for right, -1 for left
  range = [0, 0.25] 
}: { 
  position: [number, number, number], 
  title: string, 
  description: string, 
  direction?: number, 
  range: [number, number] 
}) {
  const scroll = useScroll();
  const lineRef = useRef<THREE.Group>(null);
  const textRef = useRef<THREE.Group>(null);
  
  // Starting X offset to avoid overlapping the bottle body
  const startX = 1.2 * direction;

  useFrame(() => {
    if (!lineRef.current || !textRef.current) return;
    
    // Get local scroll progress for this annotation
    const progress = scroll.range(range[0], range[1] - range[0]);
    
    // Animate line extrusion
    const lineProgress = Math.min(progress / 0.7, 1);
    const tiltProgress = progress > 0.7 ? (progress - 0.7) / 0.3 : 0;

    const mainLength = 2.0 * lineProgress;
    const tiltLength = 0.6 * tiltProgress;
    const tiltAngle = (Math.PI / 6) * direction;

    const p1 = new THREE.Vector3(startX + mainLength * direction, 0, 0);
    const p2 = new THREE.Vector3(
      p1.x + Math.cos(tiltAngle) * tiltLength * direction,
      p1.y + Math.sin(tiltAngle) * tiltLength,
      0
    );

    textRef.current.position.copy(p2);
    textRef.current.visible = progress > 0.05;
    
    textRef.current.scale.setScalar(gsap.utils.interpolate(0.8, 1, progress));
    
    const segment1 = lineRef.current.children[0] as THREE.Mesh;
    const segment2 = lineRef.current.children[1] as THREE.Mesh;

    segment1.scale.x = Math.max(mainLength, 0.0001);
    segment1.position.x = startX + (mainLength / 2) * direction;

    segment2.scale.x = Math.max(tiltLength, 0.0001);
    segment2.position.copy(p1);
    segment2.position.x += (Math.cos(tiltAngle) * tiltLength / 2) * direction;
    segment2.position.y += (Math.sin(tiltAngle) * tiltLength / 2);
    segment2.rotation.z = tiltAngle;
  });

  return (
    <group position={position}>
      <group ref={lineRef}>
        <mesh>
          <boxGeometry args={[1, 0.012, 0.012]} />
          <meshBasicMaterial color="black" />
        </mesh>
        <mesh>
          <boxGeometry args={[1, 0.012, 0.012]} />
          <meshBasicMaterial color="black" />
        </mesh>
      </group>

      <group ref={textRef}>
        <Text
          position={[0.2 * direction, 0.1, 0]}
          fontSize={0.15}
          color="black"
          anchorX={direction === 1 ? "left" : "right"}
          anchorY="bottom"
          fontWeight="bold"
        >
          {title}
        </Text>
        <Text
          position={[0.2 * direction, -0.05, 0]}
          fontSize={0.09}
          color="#333"
          maxWidth={2.5}
          anchorX={direction === 1 ? "left" : "right"}
          anchorY="top"
        >
          {description}
        </Text>
      </group>
    </group>
  );
}

function Bottle({ children }: { children?: React.ReactNode }) {
  const { scene } = useGLTF("/perfect_bottle.glb");
  const groupRef = useRef<THREE.Group>(null);
  const scroll = useScroll();

  // Holds a reference to the live shader uniform so useFrame can update it every tick
  const strawBlendUniformRef = useRef<{ value: number } | null>(null);

  useEffect(() => {
    const box = new THREE.Box3().setFromObject(scene);
    const minY = box.min.y;
    const maxY = box.max.y;
    const height = maxY - minY;

    // Straws are the thin tubes in the upper portion of the model
    const strawYMin = minY + 0.65 * height; // above 65% height mark
    const strawRadiusMax = 0.06;            // narrow XZ radius

    // Shared blend uniform — starts at 0 (original color), driven to 1 by scroll
    const blendUniform = { value: 0.0 };
    strawBlendUniformRef.current = blendUniform;

    scene.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const mat = (
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      ) as THREE.MeshStandardMaterial;

      mat.onBeforeCompile = (shader) => {
        // Uniforms
        shader.uniforms.uStrawYMin        = { value: strawYMin };
        shader.uniforms.uStrawRadiusMax   = { value: strawRadiusMax };
        shader.uniforms.uStrawBlend       = blendUniform; // live reference — mutated in useFrame

        // Vertex: pass model-space position to fragment shader
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vModelPos;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vModelPos = position;`
        );

        // Fragment: declare varyings + uniforms
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
          varying vec3 vModelPos;
          uniform float uStrawYMin;
          uniform float uStrawRadiusMax;
          uniform float uStrawBlend;`
        );

        // Blend albedo: mix original texture color → shiny grey based on uStrawBlend
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          {
            float xzR = length(vModelPos.xz);
            float isStraw = (vModelPos.y > uStrawYMin && xzR < uStrawRadiusMax) ? 1.0 : 0.0;
            vec3 greyAlbedo = vec3(0.72, 0.72, 0.72);
            diffuseColor.rgb = mix(diffuseColor.rgb, greyAlbedo, isStraw * uStrawBlend);
          }`
        );

        // Blend roughness: original → 0.08
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
          {
            float xzR = length(vModelPos.xz);
            float isStraw = (vModelPos.y > uStrawYMin && xzR < uStrawRadiusMax) ? 1.0 : 0.0;
            roughnessFactor = mix(roughnessFactor, 0.08, isStraw * uStrawBlend);
          }`
        );

        // Blend metalness: original → 0.9
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
          {
            float xzR = length(vModelPos.xz);
            float isStraw = (vModelPos.y > uStrawYMin && xzR < uStrawRadiusMax) ? 1.0 : 0.0;
            metalnessFactor = mix(metalnessFactor, 0.9, isStraw * uStrawBlend);
          }`
        );
      };

      mat.needsUpdate = true;
    });
  }, [scene]);

  useFrame((state) => {
    if (!groupRef.current) return;

    const offset = scroll.offset;
    const scrollRotation = offset * Math.PI * 2;

    const targetX = (state.mouse.y * Math.PI) / 10;
    const targetY = (state.mouse.x * Math.PI) / 6 + scrollRotation;

    groupRef.current.rotation.x = THREE.MathUtils.lerp(groupRef.current.rotation.x, targetX, 0.1);
    groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetY, 0.1);

    // Drive straw colour blend: starts at scroll 0.2, fully grey by scroll 0.5
    if (strawBlendUniformRef.current) {
      const blend = THREE.MathUtils.clamp((offset - 0.2) / 0.3, 0, 1);
      // Smooth ease-in-out
      strawBlendUniformRef.current.value = blend * blend * (3 - 2 * blend);
    }

    // Custom Scroll Animations
    const r2 = scroll.range(0.25, 0.15);
    const r3 = scroll.range(0.45, 0.2);
    const r4 = scroll.range(0.7, 0.2);

    const targetPosZ = -2 * r2;
    const targetRotZ = -(Math.PI / 10) * r2;
    const targetPosY = (Math.sin(r3 * Math.PI) * 0.8) + (Math.sin(r4 * Math.PI) * 0.2);
    const targetScale = 1 + (Math.sin(r4 * Math.PI) * 0.05);

    groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, targetPosZ, 0.1);
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetPosY, 0.1);
    groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, targetRotZ, 0.1);
    groupRef.current.scale.setScalar(THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, 0.1));
  });
  
  return (
    <Float
      speed={1} 
      rotationIntensity={0.1} 
      floatIntensity={0.2} 
    >
      <group ref={groupRef}>
        <Center>
          <primitive object={scene} scale={12} />
        </Center>
      </group>
      {children}
    </Float>
  );
}

function Scene() {
  return (
    <>
      <ambientLight intensity={1.5} />
      <directionalLight position={[10, 10, 5]} intensity={2} />
      <pointLight position={[-10, -10, -10]} intensity={1} />
      
      <Bottle>
        <Annotation 
          position={[0, 2.5, 0]} 
          title="TIMELESS FLOW" 
          description="A vessel that captures every moment. Silhouette redefined for the modern age."
          direction={1}
          range={[0.05, 0.25]}
        />
        
        <Annotation 
          position={[0, 1, 0]} 
          title="ERGONOMIC GRIP" 
          description="Sculpted for the palm. Tactile experience that connects through touch."
          direction={-1}
          range={[0.3, 0.5]}
        />

        <Annotation 
          position={[0, -1, 0]} 
          title="PURE OBSIDIAN" 
          description="Ultra-durable glass. Light-trapping surfaces dancing with deep shadows."
          direction={1}
          range={[0.5, 0.7]}
        />

        <Annotation 
          position={[0, -2.5, 0]} 
          title="FLUID GEOMETRY" 
          description="Mathematical precision meets organic beauty. 100% sustainable creation."
          direction={-1}
          range={[0.7, 0.9]}
        />
      </Bottle>
      
      <ContactShadows 
        position={[0, -3.5, 0]} 
        opacity={0.3} 
        scale={15} 
        blur={2.5} 
        far={5} 
      />
      
      <Environment preset="city" />
    </>
  );
}

export default function Experience3D() {
  useEffect(() => {
    console.log("3D Scene Mounted");
  }, []);

  return (
    <div className="fixed inset-0 z-20 bg-transparent" id="experience-3d">
      <Canvas
        shadows
        camera={{ position: [0, 0, 10], fov: 35 }}
        gl={{ antialias: true, alpha: true }}
      >
        <Suspense fallback={null}>
            <ScrollControls pages={4} damping={0.15}>
              <Scene />
            </ScrollControls>
          </Suspense>
      </Canvas>
    </div>
  );
}
