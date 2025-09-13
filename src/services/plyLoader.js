// PLY Loader for Gaussian Splat files
export class PLYLoader {
  constructor() {
    this.littleEndian = true
  }

  async load(url) {
    try {
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`Failed to load PLY file: ${response.statusText}`)
      }

      const arrayBuffer = await response.arrayBuffer()
      return this.parse(arrayBuffer)
    } catch (error) {
      throw new Error(`PLY loading error: ${error.message}`)
    }
  }

  parse(arrayBuffer) {
    const data = new Uint8Array(arrayBuffer)
    const header = this.parseHeader(data)
    const geometry = this.parseBody(data, header)
    
    return {
      positions: geometry.positions,
      colors: geometry.colors,
      scales: geometry.scales,
      rotations: geometry.rotations,
      opacity: geometry.opacity,
      count: geometry.count
    }
  }

  parseHeader(data) {
    const headerText = new TextDecoder('ascii').decode(data.slice(0, 10000))
    const headerEnd = headerText.indexOf('end_header\n')
    if (headerEnd === -1) {
      throw new Error('Invalid PLY file: end_header not found')
    }

    const headerLines = headerText.slice(0, headerEnd).split('\n')
    const header = {
      vertexCount: 0,
      properties: [],
      headerSize: headerEnd + 11, // 'end_header\n'.length
      format: 'ascii'
    }

    for (const line of headerLines) {
      const trimmed = line.trim()
      
      if (trimmed.startsWith('format ')) {
        header.format = trimmed.includes('binary_little_endian') ? 'binary_le' : 
                       trimmed.includes('binary_big_endian') ? 'binary_be' : 'ascii'
      } else if (trimmed.startsWith('element vertex ')) {
        header.vertexCount = parseInt(trimmed.split(' ')[2])
      } else if (trimmed.startsWith('property ')) {
        const parts = trimmed.split(' ')
        const type = parts[1]
        const name = parts[2]
        header.properties.push({ type, name })
      }
    }

    return header
  }

  parseBody(data, header) {
    const bodyData = data.slice(header.headerSize)
    const vertexCount = header.vertexCount
    
    // Initialize arrays
    const positions = new Float32Array(vertexCount * 3)
    const colors = new Float32Array(vertexCount * 3)
    const scales = new Float32Array(vertexCount * 3)
    const rotations = new Float32Array(vertexCount * 4)
    const opacity = new Float32Array(vertexCount)

    if (header.format === 'ascii') {
      return this.parseASCII(bodyData, header, positions, colors, scales, rotations, opacity)
    } else {
      return this.parseBinary(bodyData, header, positions, colors, scales, rotations, opacity)
    }
  }

  parseASCII(bodyData, header, positions, colors, scales, rotations, opacity) {
    const bodyText = new TextDecoder('ascii').decode(bodyData)
    const lines = bodyText.trim().split('\n')
    const vertexCount = Math.min(lines.length, header.vertexCount)

    for (let i = 0; i < vertexCount; i++) {
      const values = lines[i].trim().split(/\s+/).map(v => parseFloat(v))
      let valueIndex = 0

      // Parse based on property order
      for (const prop of header.properties) {
        const value = values[valueIndex++]
        
        switch (prop.name) {
          case 'x': positions[i * 3] = value; break
          case 'y': positions[i * 3 + 1] = value; break
          case 'z': positions[i * 3 + 2] = value; break
          case 'red': colors[i * 3] = value / 255; break
          case 'green': colors[i * 3 + 1] = value / 255; break
          case 'blue': colors[i * 3 + 2] = value / 255; break
          case 'scale_0': scales[i * 3] = Math.exp(value); break
          case 'scale_1': scales[i * 3 + 1] = Math.exp(value); break
          case 'scale_2': scales[i * 3 + 2] = Math.exp(value); break
          case 'rot_0': rotations[i * 4] = value; break
          case 'rot_1': rotations[i * 4 + 1] = value; break
          case 'rot_2': rotations[i * 4 + 2] = value; break
          case 'rot_3': rotations[i * 4 + 3] = value; break
          case 'opacity': opacity[i] = 1 / (1 + Math.exp(-value)); break // sigmoid
        }
      }
    }

    return { positions, colors, scales, rotations, opacity, count: vertexCount }
  }

  parseBinary(bodyData, header, positions, colors, scales, rotations, opacity) {
    const view = new DataView(bodyData.buffer, bodyData.byteOffset)
    const littleEndian = header.format === 'binary_le'
    let offset = 0

    // Calculate stride (bytes per vertex)
    let stride = 0
    for (const prop of header.properties) {
      switch (prop.type) {
        case 'float': stride += 4; break
        case 'uchar': stride += 1; break
        case 'int': stride += 4; break
        default: stride += 4; break
      }
    }

    for (let i = 0; i < header.vertexCount; i++) {
      let propOffset = 0

      for (const prop of header.properties) {
        let value
        
        switch (prop.type) {
          case 'float':
            value = view.getFloat32(offset + propOffset, littleEndian)
            propOffset += 4
            break
          case 'uchar':
            value = view.getUint8(offset + propOffset)
            propOffset += 1
            break
          case 'int':
            value = view.getInt32(offset + propOffset, littleEndian)
            propOffset += 4
            break
          default:
            value = view.getFloat32(offset + propOffset, littleEndian)
            propOffset += 4
            break
        }

        switch (prop.name) {
          case 'x': positions[i * 3] = value; break
          case 'y': positions[i * 3 + 1] = value; break
          case 'z': positions[i * 3 + 2] = value; break
          case 'red': colors[i * 3] = value / 255; break
          case 'green': colors[i * 3 + 1] = value / 255; break
          case 'blue': colors[i * 3 + 2] = value / 255; break
          case 'scale_0': scales[i * 3] = Math.exp(value); break
          case 'scale_1': scales[i * 3 + 1] = Math.exp(value); break
          case 'scale_2': scales[i * 3 + 2] = Math.exp(value); break
          case 'rot_0': rotations[i * 4] = value; break
          case 'rot_1': rotations[i * 4 + 1] = value; break
          case 'rot_2': rotations[i * 4 + 2] = value; break
          case 'rot_3': rotations[i * 4 + 3] = value; break
          case 'opacity': opacity[i] = 1 / (1 + Math.exp(-value)); break
        }
      }

      offset += stride
    }

    return { positions, colors, scales, rotations, opacity, count: header.vertexCount }
  }
}
