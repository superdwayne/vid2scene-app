import { vid2sceneAPI } from '../services/api'

// Advanced Gaussian Splat Renderer
export class GaussianSplatRenderer {
  constructor(scene, camera, renderer) {
    this.scene = scene
    this.camera = camera
    this.renderer = renderer
    this.splatMesh = null
    this.splatCount = 0
  }

  async loadSplatData(jobId, apiKey) {
    try {
      console.log('Loading splat data for job:', jobId)
      
      // Set API key
      vid2sceneAPI.setApiKey(apiKey)
      
      // Try SPZ format first (optimized for web)
      try {
        console.log('Attempting to load SPZ format...')
        const spzResponse = await vid2sceneAPI.getSplatData(jobId, 'spz')
        return await this.loadSPZData(spzResponse)
      } catch (spzError) {
        console.warn('SPZ loading failed:', spzError.message)
      }

      // Fallback to PLY
      try {
        console.log('Attempting to load PLY format...')
        const plyResponse = await vid2sceneAPI.getSplatData(jobId, 'ply')
        return await this.loadPLYData(plyResponse)
      } catch (plyError) {
        console.warn('PLY loading failed:', plyError.message)
      }

      throw new Error('Failed to load splat data in any supported format')
    } catch (error) {
      console.error('Splat loading error:', error)
      throw error
    }
  }

  async loadSPZData(response) {
    const arrayBuffer = await response.arrayBuffer()
    const data = new Uint8Array(arrayBuffer)
    
    // SPZ is a compressed format - for now we'll parse it as binary data
    // In a real implementation, you'd need the specific SPZ decoder
    return this.parseBinarySplatData(data)
  }

  async loadPLYData(response) {
    const arrayBuffer = await response.arrayBuffer()
    const data = new Uint8Array(arrayBuffer)
    
    // Check if it's binary or ASCII PLY
    const header = new TextDecoder('ascii').decode(data.slice(0, 1000))
    
    if (header.includes('format ascii')) {
      return this.parseASCIISplatData(data)
    } else {
      return this.parseBinarySplatData(data)
    }
  }

  parseASCIISplatData(data) {
    const text = new TextDecoder('ascii').decode(data)
    const lines = text.split('\n')
    
    let vertexCount = 0
    let headerEnd = 0
    let dataStart = 0
    
    // Parse header
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (line.startsWith('element vertex')) {
        vertexCount = parseInt(line.split(' ')[2])
      }
      if (line === 'end_header') {
        headerEnd = i
        dataStart = i + 1
        break
      }
    }
    
    // Parse vertex data
    const positions = new Float32Array(vertexCount * 3)
    const colors = new Float32Array(vertexCount * 4) // RGBA
    const scales = new Float32Array(vertexCount * 3)
    const rotations = new Float32Array(vertexCount * 4)
    
    for (let i = 0; i < vertexCount && (dataStart + i) < lines.length; i++) {
      const values = lines[dataStart + i].trim().split(/\s+/).map(parseFloat)
      
      if (values.length >= 3) {
        // Position
        positions[i * 3] = values[0] || 0
        positions[i * 3 + 1] = values[1] || 0
        positions[i * 3 + 2] = values[2] || 0
        
        // Colors (assuming RGB values 0-255)
        colors[i * 4] = (values[3] || 128) / 255
        colors[i * 4 + 1] = (values[4] || 128) / 255
        colors[i * 4 + 2] = (values[5] || 128) / 255
        colors[i * 4 + 3] = 1.0 // Alpha
        
        // Scales (if available)
        if (values.length > 6) {
          scales[i * 3] = Math.exp(values[6] || 0)
          scales[i * 3 + 1] = Math.exp(values[7] || 0)
          scales[i * 3 + 2] = Math.exp(values[8] || 0)
        } else {
          scales[i * 3] = scales[i * 3 + 1] = scales[i * 3 + 2] = 0.02
        }
        
        // Rotations (quaternion)
        if (values.length > 9) {
          rotations[i * 4] = values[9] || 0
          rotations[i * 4 + 1] = values[10] || 0
          rotations[i * 4 + 2] = values[11] || 0
          rotations[i * 4 + 3] = values[12] || 1
        } else {
          rotations[i * 4] = rotations[i * 4 + 1] = rotations[i * 4 + 2] = 0
          rotations[i * 4 + 3] = 1
        }
      }
    }
    
    return {
      positions,
      colors,
      scales,
      rotations,
      count: vertexCount
    }
  }

  parseBinarySplatData(data) {
    // Simple binary parsing - this is a basic implementation
    // Real Gaussian splat files have specific binary formats
    const view = new DataView(data.buffer)
    const vertexCount = Math.min(Math.floor(data.length / 48), 100000) // Estimate
    
    const positions = new Float32Array(vertexCount * 3)
    const colors = new Float32Array(vertexCount * 4)
    const scales = new Float32Array(vertexCount * 3)
    
    let offset = 1000 // Skip header
    
    for (let i = 0; i < vertexCount && offset + 48 < data.length; i++) {
      try {
        // Position
        positions[i * 3] = view.getFloat32(offset, true)
        positions[i * 3 + 1] = view.getFloat32(offset + 4, true)
        positions[i * 3 + 2] = view.getFloat32(offset + 8, true)
        
        // Colors
        colors[i * 4] = view.getUint8(offset + 12) / 255
        colors[i * 4 + 1] = view.getUint8(offset + 13) / 255
        colors[i * 4 + 2] = view.getUint8(offset + 14) / 255
        colors[i * 4 + 3] = 1.0
        
        // Scales
        scales[i * 3] = Math.abs(view.getFloat32(offset + 16, true)) || 0.02
        scales[i * 3 + 1] = Math.abs(view.getFloat32(offset + 20, true)) || 0.02
        scales[i * 3 + 2] = Math.abs(view.getFloat32(offset + 24, true)) || 0.02
        
        offset += 48
      } catch (e) {
        break
      }
    }
    
    return {
      positions,
      colors,
      scales,
      count: vertexCount
    }
  }

  createAdvancedSplatMesh(splatData, THREE) {
    const { positions, colors, scales, count } = splatData
    
    // Create instanced geometry for better performance
    const baseGeometry = new THREE.SphereGeometry(1, 8, 6)
    const instancedGeometry = new THREE.InstancedBufferGeometry()
    instancedGeometry.copy(baseGeometry)
    
    // Instance attributes
    const instancePositions = new THREE.InstancedBufferAttribute(positions, 3)
    const instanceColors = new THREE.InstancedBufferAttribute(colors, 4)
    const instanceScales = new THREE.InstancedBufferAttribute(scales, 3)
    
    instancedGeometry.setAttribute('instancePosition', instancePositions)
    instancedGeometry.setAttribute('instanceColor', instanceColors)
    instancedGeometry.setAttribute('instanceScale', instanceScales)
    
    // Custom shader material for Gaussian splats
    const vertexShader = `
      attribute vec3 instancePosition;
      attribute vec4 instanceColor;
      attribute vec3 instanceScale;
      
      varying vec4 vColor;
      varying vec3 vPosition;
      
      void main() {
        vColor = instanceColor;
        
        // Apply instance transform
        vec3 transformed = position * instanceScale;
        transformed += instancePosition;
        
        vPosition = transformed;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
      }
    `
    
    const fragmentShader = `
      varying vec4 vColor;
      varying vec3 vPosition;
      
      void main() {
        // Simple Gaussian-like falloff
        vec3 center = vec3(0.0);
        float dist = length(gl_PointCoord - vec2(0.5));
        float alpha = exp(-dist * dist * 2.0) * vColor.a;
        
        gl_FragColor = vec4(vColor.rgb, alpha);
      }
    `
    
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    })
    
    const mesh = new THREE.InstancedMesh(instancedGeometry, material, count)
    return mesh
  }

  createPointCloudMesh(splatData, THREE) {
    const { positions, colors, count } = splatData
    
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors.slice(0, count * 3), 3))
    
    const material = new THREE.PointsMaterial({
      size: 0.005,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      alphaTest: 0.1,
      sizeAttenuation: true
    })
    
    return new THREE.Points(geometry, material)
  }

  async renderSplats(jobId, apiKey, THREE) {
    try {
      const splatData = await this.loadSplatData(jobId, apiKey)
      console.log(`Loaded ${splatData.count} splats`)
      
      // Try advanced rendering first
      try {
        this.splatMesh = this.createAdvancedSplatMesh(splatData, THREE)
      } catch (e) {
        console.warn('Advanced rendering failed, using point cloud:', e)
        this.splatMesh = this.createPointCloudMesh(splatData, THREE)
      }
      
      this.scene.add(this.splatMesh)
      this.splatCount = splatData.count
      
      // Center and scale the model
      const box = new THREE.Box3().setFromObject(this.splatMesh)
      const center = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      
      this.splatMesh.position.copy(center.negate())
      
      // Adjust camera
      const maxDim = Math.max(size.x, size.y, size.z)
      this.camera.position.z = maxDim * 2
      
      return splatData
    } catch (error) {
      console.error('Failed to render splats:', error)
      throw error
    }
  }
}
