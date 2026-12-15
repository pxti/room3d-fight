/* Temporal camera/object motion blur for the r147 EffectComposer (HDR-safe).
   Blends the current composed frame with a short history texture. Damping can be
   driven per-frame from the game (camera turn speed + player velocity). */
( function () {

	class MotionBlurPass extends THREE.Pass {

		constructor( width = 1, height = 1, damp = 0.35 ) {

			super();
			this.damp = damp;
			this._first = true;
			this.uniforms = {
				tDiffuse: { value: null },
				tOld: { value: null },
				damp: { value: 0.0 }
			};
			const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
			this.material = new THREE.ShaderMaterial( {
				uniforms: this.uniforms,
				vertexShader,
				fragmentShader: `
					uniform sampler2D tDiffuse;
					uniform sampler2D tOld;
					uniform float damp;
					varying vec2 vUv;
					void main() {
						vec4 cur = texture2D( tDiffuse, vUv );
						vec4 old = texture2D( tOld, vUv );
						gl_FragColor = mix( cur, old, clamp( damp, 0.0, 0.94 ) );
					}`
			} );
			this.fsQuad = new THREE.FullScreenQuad( this.material );
			this.copyMaterial = new THREE.ShaderMaterial( {
				uniforms: { tDiffuse: { value: null } },
				vertexShader,
				fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D( tDiffuse, vUv ); }`
			} );
			this.copyQuad = new THREE.FullScreenQuad( this.copyMaterial );
			const opts = {
				type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
				depthBuffer: false, stencilBuffer: false
			};
			this.rtOld = new THREE.WebGLRenderTarget( width, height, opts );
			this.rtComp = new THREE.WebGLRenderTarget( width, height, opts );
		}

		render( renderer, writeBuffer, readBuffer ) {

			this.uniforms.tDiffuse.value = readBuffer.texture;
			this.uniforms.tOld.value = this.rtOld.texture;
			this.uniforms.damp.value = this._first ? 0.0 : this.damp;
			this._first = false;
			renderer.setRenderTarget( this.rtComp );
			renderer.clear();
			this.fsQuad.render( renderer );
			this.copyMaterial.uniforms.tDiffuse.value = this.rtComp.texture;
			if ( this.renderToScreen ) {
				renderer.setRenderTarget( null );
			} else {
				renderer.setRenderTarget( writeBuffer );
				if ( this.clear ) renderer.clear();
			}
			this.copyQuad.render( renderer );
			const tmp = this.rtOld;
			this.rtOld = this.rtComp;
			this.rtComp = tmp;
		}

		setSize( width, height ) {

			this.rtOld.setSize( width, height );
			this.rtComp.setSize( width, height );
			this._first = true;
		}

		dispose() {

			this.rtOld.dispose(); this.rtComp.dispose();
			this.material.dispose(); this.copyMaterial.dispose();
			this.fsQuad.dispose(); this.copyQuad.dispose();
		}
	}

	THREE.MotionBlurPass = MotionBlurPass;

} )();
