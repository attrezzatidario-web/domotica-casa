// Resa in due tempi. In movimento: un quadro leggero. Da ferma: tante pose della stessa vista, con il sole,
// il cielo e le lampade ogni volta un po' spostati; la media da' ombre morbide e bordi puliti anche sul telefono.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'

const quadro = (fragmentShader, uniforms, altro) => new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader, ...altro,
}))

export function creaResa(renderer, scena, camera, luci, { W, D }) {
  const est = renderer.extensions, fine = est.has('EXT_color_buffer_float') || est.has('EXT_color_buffer_half_float')
  const type = fine ? THREE.HalfFloatType : THREE.UnsignedByteType
  const mosso = new THREE.WebGLRenderTarget(1, 1, { type, samples: 4 }), posa = new THREE.WebGLRenderTarget(1, 1, { type }), somma = new THREE.WebGLRenderTarget(1, 1, { type, depthBuffer: false })
  const { sole, cielo, ambiente, lampione, lampade } = luci
  const fondi = quadro('uniform sampler2D a; varying vec2 vUv; void main(){ gl_FragColor = texture2D(a, vUv); }', { a: { value: posa.texture } }, {
    toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: 1,
  })
  const uscita = quadro(`uniform sampler2D a, b; uniform float t; varying vec2 vUv;
    void main(){ vec4 c = mix(texture2D(a, vUv), texture2D(b, vUv), t); gl_FragColor = vec4(c.rgb / max(c.a, 1e-4), c.a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5;
      gl_FragColor.rgb = (gl_FragColor.rgb + g / 255.) * gl_FragColor.a; }`, { a: { value: mosso.texture }, b: { value: somma.texture }, t: { value: 0 } }, { blending: THREE.NoBlending })
  const centro = new THREE.Vector3(W / 2, 0, D / 2), v = new THREE.Vector3()
  let l = 1, h = 1, scala = 1, giro = 0

  const punta = (luce, x, y, z) => { luce.position.copy(centro).addScaledVector(v.set(x, y, z).normalize(), 16); luce.shadow.needsUpdate = true }
  const solePer = (th, dx = 0, dy = 0) => { const a = th - 0.75 + dx; punta(sole, Math.sin(a), 1.25 + dy, Math.cos(a)) }
  const mostra = (t) => { uscita.material.uniforms.t.value = t; renderer.setRenderTarget(null); uscita.render(renderer) }
  const alone = (i, k) => { const x = i * k; return x - Math.floor(x) }

  return {
    fine,
    misura(larg, alt) { l = larg; h = alt; mosso.setSize(Math.round(l * scala), Math.round(h * scala)); posa.setSize(l, h); somma.setSize(l, h) },
    set scala(s) { scala = s; mosso.setSize(Math.round(l * s), Math.round(h * s)) },
    get scala() { return scala },
    veloce(th) {
      giro = th
      solePer(th)
      ambiente.intensity = 1.25; cielo.intensity = 0; sole.intensity = 3; lampione.intensity = 0
      for (const x of lampade) x.luce.intensity = x.v * x.forza * 0.7
      renderer.setRenderTarget(mosso); renderer.clear(); renderer.render(scena, camera)
      mostra(0)
    },
    // una posa in piu'; n = quante in tutto
    affina(i, n) {
      const a = alone(i + 0.5, 0.7548776662), b = alone(i + 0.5, 0.5698402910), c = alone(i + 0.5, 0.8191725134), d = alone(i + 0.5, 0.6710436067)
      solePer(giro, (a - 0.5) * 0.16, (b - 0.5) * 0.16)
      const r = Math.sqrt(c * 0.97), f = d * 6.2832
      punta(cielo, r * Math.cos(f), Math.sqrt(1 - r * r) + 0.02, r * Math.sin(f))
      ambiente.intensity = 0.3; cielo.intensity = 2.35; sole.intensity = 3
      const accese = lampade.filter((x) => x.v > 0.01)
      for (const x of lampade) x.luce.intensity = 0
      if (accese.length) {
        const x = accese[i % accese.length]
        lampione.position.copy(x.luce.position).add(v.set((a - 0.5) * 0.14, (c - 0.5) * 0.1, (b - 0.5) * 0.14))
        lampione.color.copy(x.luce.color); lampione.distance = x.luce.distance
        lampione.intensity = x.v * x.forza * accese.length * 0.8
        lampione.shadow.needsUpdate = true
      } else lampione.intensity = 0
      camera.setViewOffset(l, h, a - 0.5, b - 0.5, l, h)
      renderer.setRenderTarget(posa); renderer.clear(); renderer.render(scena, camera)
      camera.clearViewOffset()
      fondi.material.blendAlpha = 1 / (i + 1)
      renderer.setRenderTarget(somma); fondi.render(renderer)
      const t = Math.min(1, (i + 1) / (n * 0.6))
      mostra(t * t * (3 - 2 * t))
    },
    distruggi() { for (const x of [mosso, posa, somma, fondi, uscita]) x.dispose(); fondi.material.dispose(); uscita.material.dispose() },
  }
}
